//! Ordinary visit and ASL run verdicts and their resolutions.
use super::{
    model::{ManifestConfig, Verdict},
    validation::validate_review_target,
};
use anyhow::{Result, ensure};
use std::{collections::BTreeMap, path::Path};

fn capture_timestamp(root: &Path, subject_session: &String, value: &mut Option<Verdict>) {
    if let Some(verdict) = value {
        verdict.set_at = crate::manifest::read_prior_modules_mtimes_impl(
            root,
            std::slice::from_ref(subject_session),
        )
        .get(subject_session)
        .copied()
        .flatten()
        .unwrap_or(0);
    }
}

fn set_or_clear(verdicts: &mut BTreeMap<String, Verdict>, key: &str, value: Option<Verdict>) {
    if let Some(value) = value {
        verdicts.insert(key.to_owned(), value);
    } else {
        verdicts.remove(key);
    }
}

pub(super) fn set_verdict(
    manifest: &mut ManifestConfig,
    root: &Path,
    subject_session: String,
    reviewer_id: Option<String>,
    run: Option<String>,
    mut value: Option<Verdict>,
) -> Result<()> {
    validate_review_target(&subject_session, run.as_deref())?;
    let id = reviewer_id.unwrap_or_else(|| manifest.active_reviewer_id.clone());
    ensure!(
        manifest.reviewers.iter().any(|reviewer| reviewer.id == id),
        "Reviewer is not registered"
    );
    capture_timestamp(root, &subject_session, &mut value);
    let existing = match &run {
        Some(run) => manifest
            .run_verdicts
            .get(&id)
            .and_then(|visits| visits.get(&subject_session))
            .and_then(|runs| runs.get(run)),
        None => manifest
            .verdicts
            .get(&id)
            .and_then(|visits| visits.get(&subject_session)),
    };
    if existing == value.as_ref() {
        return Ok(());
    }
    if let Some(run) = run {
        let runs = manifest
            .run_verdicts
            .entry(id)
            .or_default()
            .entry(subject_session.clone())
            .or_default();
        set_or_clear(runs, &run, value);
        if let Some(resolutions) = manifest.resolved_run_verdicts.get_mut(&subject_session) {
            resolutions.remove(&run);
        }
        manifest.run_verdicts.retain(|_, visits| {
            visits.retain(|_, runs| !runs.is_empty());
            !visits.is_empty()
        });
        manifest
            .resolved_run_verdicts
            .retain(|_, runs| !runs.is_empty());
    } else {
        let visits = manifest.verdicts.entry(id).or_default();
        set_or_clear(visits, &subject_session, value);
        manifest.resolved_verdicts.remove(&subject_session);
    }
    Ok(())
}

pub(super) fn set_resolution(
    manifest: &mut ManifestConfig,
    root: &Path,
    subject_session: String,
    run: Option<String>,
    mut value: Option<Verdict>,
) -> Result<()> {
    validate_review_target(&subject_session, run.as_deref())?;
    capture_timestamp(root, &subject_session, &mut value);
    if let Some(run) = run {
        if value.is_none()
            && !manifest
                .resolved_run_verdicts
                .get(&subject_session)
                .is_some_and(|runs| runs.contains_key(&run))
        {
            return Ok(());
        }
        let runs = manifest
            .resolved_run_verdicts
            .entry(subject_session)
            .or_default();
        set_or_clear(runs, &run, value);
    } else {
        set_or_clear(&mut manifest.resolved_verdicts, &subject_session, value);
    }
    manifest
        .resolved_run_verdicts
        .retain(|_, runs| !runs.is_empty());
    Ok(())
}
