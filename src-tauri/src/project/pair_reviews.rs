//! Pair-only acceptance and exact processing evidence; ordinary verdicts are unchanged.
use super::{model::*, validation::validate_review_target};
use crate::{processing::SubjectInfo, visualization::pair_evidence::RunEndpoint};
use anyhow::{Result, ensure};
use std::path::Path;

impl PairReview {
    pub(crate) fn matches(&self, reference: &RunEndpoint, compared: &RunEndpoint) -> bool {
        (&self.reference == reference && &self.compared == compared)
            || (&self.reference == compared && &self.compared == reference)
    }

    pub(crate) fn freshness(
        &self,
        reference: &RunEndpoint,
        reference_completion: &RunCompletion,
        compared_completion: &RunCompletion,
    ) -> PairReviewFreshness {
        let (saved_reference, saved_compared) = if &self.reference == reference {
            (&self.reference_completion, &self.compared_completion)
        } else {
            (&self.compared_completion, &self.reference_completion)
        };
        let comparisons = [
            (saved_reference.structural, reference_completion.structural),
            (saved_reference.asl, reference_completion.asl),
            (saved_compared.structural, compared_completion.structural),
            (saved_compared.asl, compared_completion.asl),
        ];
        if comparisons
            .iter()
            .any(|(saved, current)| matches!((saved, current), (Some(a), Some(b)) if a != b))
        {
            PairReviewFreshness::Stale
        } else if comparisons.iter().any(|(a, b)| a.is_none() || b.is_none()) {
            PairReviewFreshness::Unverifiable
        } else {
            PairReviewFreshness::Current
        }
    }
}

pub(crate) fn completion(root: &Path, endpoint: &RunEndpoint) -> RunCompletion {
    let millis = |time: Option<std::time::SystemTime>| {
        time.and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
            .and_then(|duration| i64::try_from(duration.as_millis()).ok())
    };
    RunCompletion {
        structural: millis(crate::processing::get_structural_completion_time(
            root,
            &endpoint.subject_session,
        )),
        asl: millis(crate::processing::get_asl_completion_time(
            root,
            &endpoint.subject_session,
            &endpoint.run,
        )),
    }
}

fn subject(endpoint: &RunEndpoint) -> Result<&str> {
    validate_review_target(&endpoint.subject_session, Some(&endpoint.run))?;
    let labels = endpoint
        .subject_session
        .strip_prefix("sub-")
        .and_then(|s| s.split_once('_'));
    let (subject, visit) =
        labels.ok_or_else(|| anyhow::anyhow!("Pair endpoint requires a subject and visit"))?;
    ensure!(
        !subject.is_empty() && !visit.is_empty() && !visit.contains('_'),
        "Invalid pair endpoint"
    );
    Ok(subject)
}

fn validate_endpoints(reference: &RunEndpoint, compared: &RunEndpoint) -> Result<()> {
    ensure!(
        subject(reference)? == subject(compared)?,
        "Pair endpoints require the same subject"
    );
    ensure!(
        reference.subject_session != compared.subject_session,
        "Pair endpoints require different visits"
    );
    Ok(())
}

pub(crate) fn validate(review: &PairReview) -> Result<()> {
    validate_endpoints(&review.reference, &review.compared)?;
    let reason = review.reason.trim();
    ensure!(
        !reason.is_empty() && reason.chars().count() <= 500,
        "Pair reason requires 1 to 500 Unicode characters after trimming"
    );
    ensure!(
        [
            review.reference_completion.structural,
            review.reference_completion.asl,
            review.compared_completion.structural,
            review.compared_completion.asl,
        ]
        .iter()
        .flatten()
        .all(|time| *time >= 0),
        "Invalid pair completion reference"
    );
    Ok(())
}

pub(crate) fn remove(
    manifest: &mut ManifestConfig,
    reviewer_id: &str,
    reference: &RunEndpoint,
    compared: &RunEndpoint,
) -> Result<()> {
    validate_endpoints(reference, compared)?;
    ensure!(
        manifest.reviewers.iter().any(|r| r.id == reviewer_id),
        "Reviewer is not registered"
    );
    if let Some(reviews) = manifest.pair_reviews.get_mut(reviewer_id) {
        reviews.retain(|saved| !saved.matches(reference, compared));
        if reviews.is_empty() {
            manifest.pair_reviews.remove(reviewer_id);
        }
    }
    Ok(())
}

pub(crate) fn acquired<'a>(
    inventory: &'a [SubjectInfo],
    endpoint: &RunEndpoint,
) -> Option<&'a SubjectInfo> {
    let mut visits = inventory
        .iter()
        .filter(|visit| visit.subject_session == endpoint.subject_session);
    let visit = visits.next()?;
    (visits.next().is_none()
        && visit
            .source_files
            .iter()
            .any(|image| image.asl_run.as_ref() == Some(&endpoint.run)))
    .then_some(visit)
}

pub(crate) fn upsert(
    document: &mut ProjectDocument,
    root: &Path,
    reviewer_id: String,
    mut review: PairReview,
    reaffirm: bool,
) -> Result<()> {
    validate(&review)?;
    ensure!(
        document
            .ui_state
            .manifest
            .reviewers
            .iter()
            .any(|r| r.id == reviewer_id),
        "Reviewer is not registered"
    );
    let inventory = crate::processing::subjects::list_subjects_impl(
        root.display().to_string(),
        Some(
            if document.project_meta.data_source == DataSource::Bids {
                "bids"
            } else {
                "dicom"
            }
            .into(),
        ),
    )
    .map_err(|error| anyhow::anyhow!(error.message))?;
    let reference = acquired(&inventory, &review.reference);
    let compared = acquired(&inventory, &review.compared);
    ensure!(
        matches!((reference, compared), (Some(a), Some(b)) if a.subject == b.subject && a.session != b.session),
        "Pair endpoints must be current acquired runs in different visits of one subject"
    );
    let current_reference = completion(root, &review.reference);
    let current_compared = completion(root, &review.compared);
    if reaffirm {
        ensure!(
            review.reference_completion == current_reference
                && review.compared_completion == current_compared,
            "Processing evidence changed; refresh before reaffirming"
        );
    }
    review.reason = review.reason.trim().to_owned();
    let reviews = document
        .ui_state
        .manifest
        .pair_reviews
        .entry(reviewer_id)
        .or_default();
    let existing = reviews
        .iter_mut()
        .find(|saved| saved.matches(&review.reference, &review.compared));
    if let Some(saved) = existing {
        let unchanged = saved.reason == review.reason && saved.choice == review.choice;
        if unchanged && !reaffirm {
            return Ok(());
        }
        ensure!(
            !reaffirm || unchanged,
            "Reaffirmation requires the unchanged choice and reason"
        );
        let (reference_completion, compared_completion) = if saved.reason == review.reason {
            if saved.reference != review.reference {
                std::mem::swap(&mut review.reference, &mut review.compared);
                (current_compared, current_reference)
            } else {
                (current_reference, current_compared)
            }
        } else {
            (current_reference, current_compared)
        };
        review.reference_completion = reference_completion;
        review.compared_completion = compared_completion;
        *saved = review;
    } else {
        ensure!(!reaffirm, "No saved pair judgment to reaffirm");
        review.reference_completion = current_reference;
        review.compared_completion = current_compared;
        reviews.push(review);
    }
    Ok(())
}
