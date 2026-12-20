## MODIFIED Requirements

### Requirement: Remove registered reviewer

Reviewer removal SHALL preserve remaining indexed state, retain at least one reviewer, update active selection, and require UI consent before permanent loss of visit ratings, run ratings or visit-pair judgments without duplicating confirmation in configuration actions.

#### Scenario: A reviewer with or without verdicts is removed

- **WHEN** removal of a registered reviewer is accepted
- **THEN** removal SHALL delete the selected reviewer and only that reviewer's visit, run and pair slices, preserving remaining reviewers and their records. Removing the active reviewer SHALL select the first remaining reviewer. The sole remaining reviewer SHALL NOT be removable. Reducing the count to one SHALL clear existing resolution entries but SHALL NOT clear surviving reviewer identity, unwrap verdicts or remove surviving pair judgments. Valid removal SHALL autosave.
- **AND** the UI SHALL obtain existing permanent-data-loss consent if any of these slices is nonempty; cancellation SHALL make no change. The configuration action SHALL NOT request confirmation itself.

#### Scenario: Remove reviewer with no verdicts removes immediately

- **WHEN** more than one reviewer exists and the selected reviewer has no visit, run or pair records
- **THEN** the reviewer SHALL be removable without confirmation.

#### Scenario: Configuration removal with existing verdicts removes immediately

- **WHEN** a consented removal action reaches accepted configuration
- **THEN** that reviewer and their slices SHALL be removed without a second prompt.

#### Scenario: UI confirms removal of a nonempty verdict slice

- **WHEN** removal targets a nonempty visit, run or pair slice, including a reviewer whose only saved work is a pair reason
- **THEN** the UI SHALL identify the permanent loss and cancellation SHALL preserve all records.

#### Scenario: Removing second-to-last reviewer preserves sole identity

- **WHEN** removal reduces two reviewers to one
- **THEN** the remaining registry, active ID and indexed records SHALL remain while resolutions clear. Renaming the survivor SHALL NOT change ownership of their saved pair judgments.

#### Scenario: Removing active reviewer reassigns selection

- **WHEN** the active reviewer is removed
- **THEN** the first remaining reviewer SHALL become active.
