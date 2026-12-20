## ADDED Requirements

### Requirement: Compare visits from QC Selection

QC Selection SHALL expose **Compare visits…** on visit and actual ASL run rows for the current reviewer. A run row SHALL supply its exact run as Reference. A visit row SHALL prefill its only real run or require an explicit choice among multiple runs; neither entry SHALL guess the Compared visit. A visit without actual ASL runs SHALL NOT generate a synthetic comparison. Access and run editing SHALL respect existing project/processing guards and No Info rules.

#### Scenario: Return from a filtered work list

- **WHEN** a reviewer filters to `014`, Week 12 and opens its visit row with two ASL runs
- **THEN** Reference SHALL show Week 12 and **Choose run…**, Compared SHALL be unset, and the reviewer's identity SHALL be fixed to the initiating tab. Opening the run 02 row instead SHALL select run 02 even if its map is missing.
- **AND** returning SHALL preserve that tab, work list filters, page and existing row drafts and restore focus to the action.

### Requirement: Saved visit comparisons in the reviewer's work list

**Saved visit comparisons** SHALL list only the current reviewer's saved pairs, once per exact unordered pair, including in sole-reviewer mode without tabs. Each entry SHALL show subject, both visit/run labels in note-authored order, decision, reason and any **Stale** or unavailable-evidence indication. **Open comparison** SHALL restore those identities and reviewer.

#### Scenario: Pair reviews stay separate from required ratings

- **WHEN** two reviewers disagree about a pair, one records **Needs review**, or one has a stale pair
- **THEN** each reviewer SHALL see only their own record. Pair records SHALL NOT assign another reviewer, add visit/run work units, change completion/filter counts, create adjudication, change agreement/κ, affect processing or exclusions, block Preview & Export, or add rows, columns or text to the ratings CSV/TSV or existing reports.

#### Scenario: Reopen after the inventory changes

- **WHEN** a saved run no longer exists in the current inventory
- **THEN** the entry SHALL remain readable with the saved identities and reason. Opening it SHALL identify the missing side; the application SHALL NOT silently substitute a sibling, create a phantom work-list row, or allow a new save against a nonexistent pair.
