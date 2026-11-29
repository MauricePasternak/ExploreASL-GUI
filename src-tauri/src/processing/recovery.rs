//! Processing settlement policy under active native ownership.
use super::{journal::relative, record::*, transaction::LaunchTransaction, types::*};
use crate::fs_safety::ProjectDirectory;
use anyhow::{Context, Result};
use std::path::Path;

pub(crate) fn validate(
    root: &Path,
    accepted_project_id: Option<&str>,
) -> Result<Option<ProcessingRecord>> {
    let current = current_for_project(root, accepted_project_id)?;
    validate_archives(root, current.as_ref())?;
    if let Some(record) = &current {
        // A copied unresolved record is readable only to publish Interrupted.
        // Its old journal identity cannot authorize automatic mutation.
        if journal_exists(record)? {
            if record.directory_matches(root)? {
                LaunchTransaction::reopen(root, &record.run_id.to_string())?;
            } else {
                super::journal::validate_copied(root, record.run_id)?;
            }
        } else {
            super::journal::compaction_state(root, record.run_id)?;
        }
    }
    Ok(current)
}
pub(crate) fn journal_exists(record: &ProcessingRecord) -> Result<bool> {
    match ProjectDirectory::open(&record.project_root)?
        .open_regular(&relative(&record.launch_journal)?)
    {
        Ok(_) => Ok(true),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error.into()),
    }
}

pub(crate) fn cleanup_archive(record: &ProcessingRecord) -> Result<()> {
    if !record.directory_matches(&record.project_root)? {
        return super::journal::compaction_state(&record.project_root, record.run_id);
    }
    if !journal_exists(record)? {
        return Ok(());
    }
    let mut transaction =
        LaunchTransaction::reopen(&record.project_root, &record.run_id.to_string())?;
    if transaction.cleanup_pending() {
        transaction.cleanup()?;
    }
    super::journal::compaction_state(&record.project_root, record.run_id)?;
    Ok(())
}

fn ready_mtime(directory: &ProjectDirectory, target: &ExpectedTarget) -> Result<u64> {
    let file = directory
        .open_regular(&relative(&target.ready_path()?)?)?
        .into_std();
    Ok(file
        .metadata()?
        .modified()?
        .duration_since(std::time::UNIX_EPOCH)?
        .as_millis() as u64)
}

pub(crate) fn module_ready_mtime(record: &ProcessingRecord, module: &str) -> Result<Option<i64>> {
    let directory = ProjectDirectory::open(&record.project_root)?;
    let mut latest = None;
    for target in record
        .expected_targets
        .iter()
        .filter(|target| target.module == module && target.complete)
    {
        if let Ok(mtime) = ready_mtime(&directory, target)
            && record
                .execution_committed_at_ms
                .is_some_and(|boundary| mtime >= boundary)
        {
            latest = Some(latest.map_or(mtime, |value: u64| value.max(mtime)));
        }
    }
    Ok(latest.map(|value| value as i64))
}

fn audit(record: &mut ProcessingRecord) -> Result<()> {
    let directory = ProjectDirectory::open(&record.project_root)?;
    let boundary = record
        .execution_committed_at_ms
        .context("Execution freshness boundary is missing")?;
    let mut missing = Vec::new();
    for target in &mut record.expected_targets {
        let path = target.ready_path()?;
        let evidence = ready_mtime(&directory, target);
        target.complete = evidence.as_ref().is_ok_and(|mtime| *mtime >= boundary);
        if target.complete && target.module == "population" {
            record.population_ready_mtime_ms = evidence.ok();
        }
        if !target.complete {
            missing.push(path);
        }
    }
    if !missing.is_empty() {
        anyhow::bail!(
            "Missing, stale or unsafe ready target(s): {}",
            missing.join(", ")
        );
    }
    Ok(())
}

pub(crate) fn recover(
    root: &Path,
    accepted_project_id: Option<&str>,
) -> Result<Option<ProcessingRecord>> {
    let Some(previous) = validate(root, accepted_project_id)? else {
        return Ok(None);
    };
    if previous.lifecycle.is_terminal() {
        if previous.available_action != AvailableAction::ConfirmStopped
            && !previous.directory_matches(root)?
        {
            // A terminal result can be copied before its source cleans up.
            // Reconcile only proven settled evidence; don't adopt its journal.
            super::journal::compaction_state(root, previous.run_id).context(
                "Copied terminal processing record requires cleanup in the source project; use a verified settled copy"
            )?;
        }
        return Ok(Some(previous));
    }
    let mut next = previous.clone();
    // Preserve the old directory binding as well as the journal. Only exact
    // stop confirmation can adopt either at a copied root.
    next.set_lifecycle(ProcessingLifecycle::Interrupted)?;
    next.available_action = AvailableAction::ConfirmStopped;
    next.error = Some(ProcessingError { code: "interrupted".into(), message: "Processing ownership ended outside this native process. Confirm external workers stopped before cleanup.".into() });
    next.terminal_revision = None;
    next.terminal_summary = None;
    persist_for_project(&next, Some(&previous), accepted_project_id)?;
    Ok(Some(next))
}

/// Settle current in-process ownership. Restore preparation before commit;
/// after commit preserve scientific artifacts and remove only owned residue.
pub(crate) fn settle(root: &Path) -> Result<Option<ProcessingRecord>> {
    let Some(previous) = validate(root, None)? else {
        return Ok(None);
    };
    anyhow::ensure!(
        previous.directory_matches(root)?,
        "Copied processing authority requires external-stop confirmation"
    );
    if previous.lifecycle.is_terminal() {
        return Ok(Some(previous));
    }
    let mut next = previous.clone();
    if journal_exists(&next)? {
        let mut transaction = LaunchTransaction::reopen(root, &next.run_id.to_string())?;
        next.execution_committed =
            transaction.recover_execution_commit(next.execution_committed)?;
        if transaction.rollback_pending() {
            transaction.rollback()?;
        }
    }
    let complete_exits = next.logical_exits.len() == next.request.workers as usize;
    let worker_failure = next.logical_exits.iter().any(|exit| exit.exit_code != 0);
    let outcome = if next.cancellation_requested {
        ProcessingLifecycle::Cancelled
    } else if next.error.is_some() {
        ProcessingLifecycle::Failed
    } else if !next.execution_committed {
        next.error = Some(ProcessingError {
            code: "interruptedPreparation".into(),
            message:
                "Processing preparation was interrupted and prior owned artifacts were restored."
                    .into(),
        });
        ProcessingLifecycle::Failed
    } else {
        let targets = audit(&mut next);
        if !complete_exits || worker_failure {
            next.error = Some(ProcessingError {
                code: "workerFailed".into(),
                message:
                    "Every requested processing worker must have successful durable exit evidence"
                        .into(),
            });
            ProcessingLifecycle::Failed
        } else if let Err(error) = targets {
            next.error = Some(ProcessingError {
                code: "targetAudit".into(),
                message: format!("{error:#}"),
            });
            ProcessingLifecycle::Failed
        } else {
            ProcessingLifecycle::Completed
        }
    };
    if outcome == ProcessingLifecycle::Cancelled
        && next.lifecycle != ProcessingLifecycle::Cancelling
    {
        next.set_lifecycle(ProcessingLifecycle::Cancelling)?;
    }
    if outcome == ProcessingLifecycle::Completed && next.lifecycle == ProcessingLifecycle::Running {
        next.set_lifecycle(ProcessingLifecycle::Finalizing)?;
    }
    next.set_lifecycle(outcome)?;
    super::record::persist(&next, Some(&previous))?;
    Ok(Some(next))
}
