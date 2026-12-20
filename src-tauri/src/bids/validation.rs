//! Advisory whole-dataset validation using the pinned Rust validator.
use crate::{
    app::state::AppState,
    error::{CommandError, MutexExt},
    import::ImportLifecycle,
    project::{model::DataSource, ownership},
};
use anyhow::{Context, Result};
use bids_validator_rs::{ValidationOptions, schema, validate_path};
use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, sync::Arc};

// Keep dependency identity alongside the Cargo.toml revision pin.
const VALIDATOR_REVISION: &str = "21e177f2e7de556401ddd9a510b8df3bb19d3bf7";
const VALIDATOR_VERSION: &str = "0.1.20261031";

#[derive(Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "lowercase")]
pub enum BidsValidationSeverity {
    Error,
    Warning,
}

#[derive(Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct BidsValidationIssue {
    pub code: String,
    pub severity: BidsValidationSeverity,
    pub location: Option<String>,
    pub sub_code: Option<String>,
    pub issue_message: Option<String>,
    pub rule: Option<String>,
    pub affects: Option<Vec<String>>,
    #[specta(type = Option<specta_typescript::Number>)]
    pub line: Option<usize>,
}

#[derive(Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct BidsValidationIssues {
    pub issues: Vec<BidsValidationIssue>,
    pub code_messages: BTreeMap<String, String>,
}

#[derive(Deserialize)]
struct Findings {
    issues: BidsValidationIssues,
}

#[derive(Debug, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct BidsValidationReport {
    pub issues: BidsValidationIssues,
    pub dataset_target: String,
    #[specta(type = specta_typescript::Number)]
    pub error_count: usize,
    #[specta(type = specta_typescript::Number)]
    pub warning_count: usize,
    pub validator_revision: String,
    pub validator_version: String,
    pub schema_version: String,
    pub bids_version: String,
}

pub(crate) async fn validate_for_state(
    state: &AppState,
    generation: u64,
) -> Result<BidsValidationReport> {
    // Admission only: do not retain transition/configuration locks during the scan.
    let (ownership, source) = {
        let _transition = state
            .project_transition
            .lock_or_bail("Project transition")?;
        ownership::ensure_not_shutting_down(state).map_err(anyhow::Error::msg)?;
        let ownership = ownership::active(state).map_err(anyhow::Error::msg)?;
        let config = state.project_config.lock_or_bail("Project configuration")?;
        let active = config
            .active
            .as_ref()
            .context("No active project configuration")?;
        anyhow::ensure!(
            active.generation == generation && Arc::ptr_eq(&active.ownership, &ownership),
            "Project activation expired"
        );
        ensure_validation_admitted(state)?;
        (ownership, active.document.project_meta.data_source)
    };
    tauri::async_runtime::spawn_blocking(move || {
        ownership.verify_root_identity()?;
        let target = match source {
            DataSource::Bids => ".",
            DataSource::Dicom => "rawdata",
        };
        let root = ownership.root().join(target);
        // Reuse the cross-platform no-link/reparse directory check. This checks
        // the selected root, not the validator's traversal policy inside it.
        let _directory = crate::fs_safety::ProjectDirectory::open(&root)?;
        let root = root.canonicalize()?;
        anyhow::ensure!(
            root.starts_with(ownership.root()),
            "Validation target must remain under the active project"
        );
        let report = validate_path(&root, &ValidationOptions::default())?;
        let findings: Findings = serde_json::from_value(serde_json::to_value(report)?)?;
        let error_count = findings
            .issues
            .issues
            .iter()
            .filter(|issue| matches!(issue.severity, BidsValidationSeverity::Error))
            .count();
        let warning_count = findings.issues.issues.len() - error_count;
        let context = schema::bundled_schema_context();
        Ok(BidsValidationReport {
            issues: findings.issues,
            dataset_target: target.into(),
            error_count,
            warning_count,
            validator_revision: VALIDATOR_REVISION.into(),
            validator_version: VALIDATOR_VERSION.into(),
            schema_version: context.schema_version,
            bids_version: context.bids_version,
        })
    })
    .await?
}

fn ensure_validation_admitted(state: &AppState) -> Result<()> {
    let blocked = |details: &str| CommandError {
        message: "Validation could not complete".into(),
        details: details.into(),
    };
    {
        let import = state.import_state.lock_or_bail("Import state")?;
        anyhow::ensure!(
            !import.confirmation_required,
            blocked(
                "Import requires confirmation that external work has stopped before validation."
            )
        );
        anyhow::ensure!(
            (import.lifecycle == ImportLifecycle::Idle || import.lifecycle.is_terminal())
                && !import.launch_in_progress
                && import.cancellation.is_none(),
            blocked("Import is modifying the dataset. Wait for it to settle before validation.")
        );
    }
    let processing = state.processing_state.lock_or_bail("Processing state")?;
    anyhow::ensure!(
        !processing.current_run.as_ref().is_some_and(|run| {
            run.snapshot().available_action
                == crate::processing::record::AvailableAction::ConfirmStopped
        }),
        blocked(
            "Processing requires confirmation that external work has stopped before validation."
        )
    );
    anyhow::ensure!(
        !processing.launch_in_progress
            && processing.cancellation.is_none()
            && !processing
                .current_run
                .as_ref()
                .is_some_and(|run| !run.lifecycle.is_terminal()),
        blocked("Processing is modifying the dataset. Wait for it to settle before validation.")
    );
    Ok(())
}

#[tauri::command]
#[specta::specta]
pub async fn validate_bids_dataset(
    app: tauri::AppHandle,
    generation: u64,
) -> Result<BidsValidationReport, CommandError> {
    use tauri::Manager;
    validate_for_state(&app.state::<AppState>(), generation)
        .await
        .map_err(|error| {
            let logged = CommandError::from_error(&error, "Validation could not complete");
            error
                .downcast_ref::<CommandError>()
                .cloned()
                .unwrap_or(logged)
        })
}
