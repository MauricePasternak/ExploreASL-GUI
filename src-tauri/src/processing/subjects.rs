use super::identifiers::normalize_asl_run_id_opt;
use super::types::{SourceImage, SubjectInfo};
use crate::error::CommandError;
use crate::fs_safety::{ProjectDirectory, ProjectRelativePath};
use crate::tracing::CommandTrace;
use std::path::PathBuf;

#[tauri::command]
#[specta::specta]
pub async fn list_subjects(
    project_root: String,
    data_source: Option<String>,
) -> Result<Vec<SubjectInfo>, CommandError> {
    tauri::async_runtime::spawn_blocking(move || discover_subjects(project_root, data_source, true))
        .await
        .map_err(|error| CommandError::from(anyhow::Error::from(error)))?
}

// Native target and review inventories only need filenames.
pub(crate) fn list_subjects_impl(
    project_root: String,
    data_source: Option<String>,
) -> Result<Vec<SubjectInfo>, CommandError> {
    discover_subjects(project_root, data_source, false)
}

fn discover_subjects(
    project_root: String,
    data_source: Option<String>,
    check_sidecars: bool,
) -> Result<Vec<SubjectInfo>, CommandError> {
    let trace = CommandTrace::new("list_subjects");
    trace.arg("project_root", &project_root);
    if let Some(ref ds) = data_source {
        trace.arg("data_source", ds);
    }

    let root = PathBuf::from(&project_root);
    let scan_root = if data_source.as_deref() == Some("bids") {
        root.clone()
    } else {
        root.join("rawdata")
    };

    if !scan_root.exists() {
        trace.success(&Vec::<SubjectInfo>::new());
        return Ok(Vec::new());
    }

    let bids_subjects = crate::bids::scan::parse_bids_structure(&scan_root)
        .map_err(|error| format!("{error:#}"))
        .inspect_err(|error| trace.error(error))?;

    let directory = check_sidecars
        .then(|| ProjectDirectory::open(&scan_root).ok())
        .flatten();
    let mut subjects = Vec::new();
    for bids_sub in &bids_subjects {
        let subject_label = bids_sub
            .subject_label
            .strip_prefix("sub-")
            .unwrap_or(&bids_sub.subject_label)
            .to_string();

        for session in &bids_sub.sessions {
            let session_label = session.session_label.clone();
            let subject_session = format!("sub-{}_{}", subject_label, session_label);

            // Map BIDS run labels (or absent) to ExploreASL legacy numeric IDs ("1","2",…).
            let mut asl_runs: Vec<String> = session
                .asl_files
                .iter()
                .map(|f| normalize_asl_run_id_opt(f.run_label.as_deref()))
                .collect();
            asl_runs.sort_by(|a, b| {
                a.parse::<u32>()
                    .unwrap_or(0)
                    .cmp(&b.parse::<u32>().unwrap_or(0))
            });
            asl_runs.dedup();

            // Fallback: if perf dir exists but no ASL files found, default to ["1"]
            if asl_runs.is_empty() && session.has_perf {
                asl_runs.push("1".to_string());
            }

            let mut source_files = Vec::new();
            for file in &session.asl_files {
                let path = std::path::Path::new(&file.path)
                    .strip_prefix(&scan_root)
                    .map_err(anyhow::Error::from)?;
                source_files.push(SourceImage {
                    relative_filename: path.to_string_lossy().replace('\\', "/"),
                    asl_run: Some(normalize_asl_run_id_opt(file.run_label.as_deref())),
                    multi_pld: directory
                        .as_ref()
                        .is_some_and(|dir| has_multi_pld(dir, path)),
                });
            }
            for path in session.m0_files.iter().chain(&session.anat_files) {
                source_files.push(SourceImage {
                    relative_filename: std::path::Path::new(path)
                        .strip_prefix(&scan_root)
                        .map_err(anyhow::Error::from)?
                        .to_string_lossy()
                        .replace('\\', "/"),
                    asl_run: None,
                    multi_pld: false,
                });
            }
            source_files.sort_by(|a, b| a.relative_filename.cmp(&b.relative_filename));
            subjects.push(SubjectInfo {
                subject_session,
                subject: subject_label.clone(),
                session: session_label,
                has_structural: !session.anat_files.is_empty(),
                has_asl: !session.asl_files.is_empty(),
                asl_runs,
                source_files,
            });
        }
    }

    trace.success(&subjects);
    Ok(subjects)
}

// Check only the matching sidecar: resolving inheritance per image would rescan the cohort.
fn has_multi_pld(directory: &ProjectDirectory, image: &std::path::Path) -> bool {
    let mut path = image.to_path_buf();
    if path.extension().is_some_and(|ext| ext == "gz") {
        path.set_extension("");
    }
    path.set_extension("json");
    let Ok(bytes) = ProjectRelativePath::new(path).and_then(|path| directory.read_regular(&path))
    else {
        return false;
    };
    let Ok(metadata) = serde_json::from_slice::<serde_json::Value>(&bytes) else {
        return false;
    };
    let Some(delays) = metadata["PostLabelingDelay"].as_array() else {
        return false;
    };
    // Included M0 volumes can contribute zero placeholders.
    let mut positive = delays.iter().filter_map(|v| v.as_f64()).filter(|v| *v > 0.);
    positive
        .next()
        .is_some_and(|first| positive.any(|v| v != first))
}
