use super::{StagingEntry, StagingField, StagingIssueCode, StagingValidationIssue, issue};
use crate::app::state::AppState;
use crate::project::model::{ImportSnapshot, M0Type};

pub(super) fn assignment_issues(
    entries: &[StagingEntry],
    config: &ImportSnapshot,
) -> Vec<StagingValidationIssue> {
    let mut issues = Vec::new();
    for (index, entry) in entries.iter().enumerate() {
        if entry.modality != "ASL4D" {
            continue;
        }
        let rows = config
            .subject_rows
            .iter()
            .filter(|row| {
                let session = config
                    .session_aliases
                    .iter()
                    .rev()
                    .find(|alias| alias.captured == row.session)
                    .map_or(row.session.as_str(), |alias| alias.alias.as_str());
                row.subject == entry.subject && session == entry.session
            })
            .collect::<Vec<_>>();
        let groups = if rows.len() == 1 {
            config
                .metadata_groups
                .iter()
                .filter(|group| group.id == rows[0].group_id)
                .collect::<Vec<_>>()
        } else {
            Vec::new()
        };
        if groups.len() != 1 {
            issues.push(issue(
                StagingIssueCode::InvalidGroupAssignment,
                StagingField::Modality,
                Some(index),
                format!(
                    "Assign exactly one known metadata group to {}/{} (final BIDS session).",
                    entry.subject, entry.session
                ),
            ));
        } else if groups[0].bids_params.M0Type == Some(M0Type::Separate)
            && !entries.iter().any(|other| {
                other.modality == "M0"
                    && other.subject == entry.subject
                    && other.session == entry.session
                    && other.run_alias == entry.run_alias
            })
        {
            issues.push(issue(
                StagingIssueCode::MissingSeparateM0,
                StagingField::Modality,
                Some(index),
                format!("{}/{}/{} uses M0Type Separate. Map an M0 calibration acquisition to the same subject, BIDS session, and run, or correct the group's M0Type.", entry.subject, entry.session, entry.run_alias),
            ));
        }
    }
    issues
}

pub(crate) fn assignment_issues_for_state(
    state: &AppState,
    entries: &[StagingEntry],
) -> Vec<StagingValidationIssue> {
    if !entries.iter().any(|entry| entry.modality == "ASL4D") {
        return Vec::new();
    }
    match crate::project::config::capture_import_locked(state, "") {
        Ok(config) => assignment_issues(entries, &config),
        Err(error) => vec![issue(
            StagingIssueCode::InvalidGroupAssignment,
            StagingField::Modality,
            None,
            format!(
                "Cannot validate ASL metadata assignments: {error}. Reload the active project and review metadata groups."
            ),
        )],
    }
}

#[cfg(test)]
#[path = "assignments_test.rs"]
mod tests;
