# manifest-qc-selection Specification

## Purpose

Define QC verdict selection for manifest subjects and reviewers.

## Requirements

### Requirement: QcSelection Table Shape

QC Selection SHALL present subject/session status, group, verdict, and available artifact controls without processing selection controls, using active reviewer slices and explicit missing-artifact labels.

#### Scenario: QC Selection displays inventory for the active reviewer

- **WHEN** the QC table renders one or multiple reviewers' available subject-sessions
- **THEN** columns, artifacts, reviewer tabs, and Ungrouped labels SHALL follow these rules:

QC Selection SHALL retain Subject/Session columns, read-only Structural/ASL statuses, metadata group labels, and Neutral/Pass/Fail controls without processing row-selection controls. Structural and ASL columns SHALL expose available Logs/Errors and Report badges that open the existing log and report viewers; unavailable artifacts SHALL show No Logs or No Report, and skipped modules SHALL omit those artifact controls. Outdated reports SHALL be labeled View Outdated Report. With multiple reviewers it SHALL render labeled tabs scoped to the active reviewer. With one reviewer it SHALL render the same table without tabs, reading the sole registered reviewer's indexed slice. A missing or unmatched group assignment SHALL show "Ungrouped".

#### Scenario: Row shows metadata group label

- **WHEN** a SubjectSession belongs to a named metadata group
- **THEN** its row SHALL show that label

#### Scenario: Row with no metadata group assignment

- **WHEN** its assignment matches no group
- **THEN** the row SHALL show Ungrouped

#### Scenario: Single-reviewer mode renders without tabs

- **WHEN** exactly one reviewer exists
- **THEN** its table SHALL appear without tabs using its indexed verdicts

#### Scenario: Multi-reviewer mode renders tabbed UI

- **WHEN** multiple reviewers exist
- **THEN** labeled tabs SHALL expose only the active registered slice

#### Scenario: QC review opens processing evidence

- **WHEN** a Structural or ASL module has an available log or report and the user clicks its View Logs, View Errors, View Report, or View Outdated Report badge
- **THEN** the corresponding existing viewer SHALL open for that SubjectSession and module without changing reviewer verdicts

#### Scenario: Unavailable or skipped processing evidence

- **WHEN** a non-skipped module lacks logs or reports
- **THEN** its artifact columns SHALL show No Logs or No Report respectively; a skipped module SHALL show neither artifact control

### Requirement: Blinded Review Across Tabs

In multi-reviewer mode, a reviewer tab SHALL display only the active reviewer's verdict and staleness values for each visit or run. Each row's SegmentedControl SHALL NOT display or indicate another reviewer's verdict for that unit. Switching tabs SHALL change the displayed reviewer slice without mutating any verdict data.

#### Scenario: Switching tabs shows different reviewer verdicts

- **WHEN** reviewer `r1` set `sub-01_01` to Pass and reviewer `r2` set it to Fail, and the user switches from `r1` to `r2`
- **THEN** the SegmentedControl for `sub-01_01` SHALL change from Pass to Fail

#### Scenario: Tab switch does not mutate verdicts

- **WHEN** the user switches from reviewer `r1` to `r2` and back to `r1`
- **THEN** all verdict values for both reviewers SHALL remain unchanged

#### Scenario: Reviewer cannot infer another verdict

- **WHEN** reviewer `r1` set `sub-01_01` to Fail and active reviewer `r2` has not set a verdict for it
- **THEN** the `r2` tab SHALL display Neutral with no indicator of `r1`'s verdict

### Requirement: Per-Reviewer Completion Badge

Each reviewer tab SHALL show the live count of accepted verdicts divided by the number of eligible review units, in `N/Total` format. The work list SHALL identify these units as visits and ASL runs, not unique subjects or files. No Info units and missing or unidentified files SHALL NOT add to the denominator. Single-reviewer completion SHALL use the same counts.

#### Scenario: Badge reflects partial completion

- **WHEN** a visit has two eligible ASL runs and the active reviewer has accepted ratings for the visit and only one run
- **THEN** the badge SHALL display `2/3`. A No Info visit and its runs SHALL add nothing.

#### Scenario: Badge reflects full completion

- **WHEN** the reviewer accepts the remaining run rating
- **THEN** the badge SHALL display `3/3`.

### Requirement: Derived No-Info Status

After successful Population QC loading, a SubjectSession absent from the returned data SHALL display read-only No Info, not a user verdict. A failed QC load SHALL not itself classify rows as No Info. Otherwise, a stored verdict SHALL display its status from the active reviewer slice for every reviewer count; absence SHALL display Neutral. No Info rows SHALL not permit new verdict edits; previously stored verdicts SHALL remain stored.

#### Scenario: Missing QC outputs disable verdict control

- **WHEN** QC loading succeeds but returns no entry for a SubjectSession
- **THEN** the row SHALL display No Info without an interactive verdict control

#### Scenario: Stored verdict displayed for active reviewer

- **WHEN** the active registered reviewer's indexed entry is Fail
- **THEN** that row SHALL display Fail

### Requirement: Filter Chips With Counts

The QC Selection step SHALL display a `SegmentedControl` filter with five options, each annotated with a count badge: `All`, `Neutral`, `Pass`, `Fail`, `No Info`. Selecting a filter SHALL restrict visible rows to those matching that status. The default SHALL be `All`. In multi-reviewer mode, statuses and counts SHALL be scoped to the active reviewer's visit and run ratings only.

#### Scenario: All filter selected on first render

- **WHEN** the QC Selection step mounts
- **THEN** the default filter SHALL be `All` and the table SHALL show all rows whose displayed verdict is any of the options

#### Scenario: Counts scoped to active reviewer

- **WHEN** reviewer `r1` has 30 Pass, 15 Fail, and 5 Neutral verdicts while reviewer `r2` has different counts, and `activeReviewerId` is `r1`
- **THEN** the filter counts SHALL display Pass 30, Fail 15, and Neutral 5 from `r1` only

#### Scenario: Counts update live

- **WHEN** the user toggles a row from Neutral to Pass and the displayed verdict becomes Pass
- **THEN** the count badge for `Neutral` SHALL decrement by 1, the count badge for `Pass` SHALL increment by 1, and if the active filter is `Neutral` the row SHALL no longer be visible

#### Scenario: Enter a Fail reason in a filtered work list

- **WHEN** the reviewer selects Fail for a visit or ASL run in the Neutral or Pass filter
- **THEN** the row and required reason control SHALL remain available in that filter while the draft is pending. Filter membership and counts SHALL use the previous status until a verdict is accepted. Cancelling the draft SHALL NOT count it as Fail.

#### Scenario: Search by subject or group

- **WHEN** the reviewer searches the work list
- **THEN** search SHALL match group labels and subject labels case-insensitively, accepting subject labels with or without the `sub-` prefix and preserving leading zeros.

### Requirement: Neutral Gate For Step Progression

Next, step selection and restored preview access SHALL require every reviewer to rate each eligible visit and each actual ASL run of that visit. Visit-level QC eligibility SHALL apply to all runs in the visit. Search, pagination, collapsed rows and reviewer selection SHALL NOT relax the gate. Unfinished Fail/notes drafts SHALL retain their current guards.

#### Scenario: Next disabled while any reviewer has Neutral rows

- **WHEN** the last reviewer completes the visit but leaves one eligible ASL run Neutral
- **THEN** Next SHALL remain disabled even if the run is filtered out.

#### Scenario: Next enabled after all reviewers resolve eligible rows

- **WHEN** every reviewer accepts every eligible visit and run rating and finishes all drafts
- **THEN** Next SHALL enable. A missing individual measurement or run report in an eligible visit SHALL NOT remove an acquired run from that obligation.

#### Scenario: Single-reviewer gate unchanged

- **WHEN** there is a sole reviewer and an eligible visit with no real ASL runs
- **THEN** the accepted visit rating alone SHALL complete review of that visit.

#### Scenario: No Info is not a verdict

- **WHEN** successfully loaded QC has no entry for an inventoried visit
- **THEN** its visit and runs SHALL be displayed as No Info, remain uneditable and not block advancement, even when previous ratings remain stored. Failure of the whole QC load SHALL NOT classify visits as No Info.

### Requirement: Bulk Mark Complete As Pass

The QC Selection step SHALL provide a visit-only bulk Pass action that sets Pass on every visit whose Structural and ASL `ModuleDisplayStatus` are both `complete` and whose displayed verdict is not No Info. Visit ratings already set to another verdict SHALL be overwritten. The action SHALL leave run ratings and other reviewers' ratings unchanged.

#### Scenario: Bulk action scoped to active reviewer

- **WHEN** `activeReviewerId` is `r1`, 50 rows are complete, and the bulk action is invoked
- **THEN** 50 verdicts SHALL be set to Pass in `verdicts["r1"]` only, while other reviewer slices remain unchanged

#### Scenario: Bulk action skips No Info rows

- **WHEN** the bulk action is invoked and 50 rows are `complete`, 2 rows are `No Info`, and 10 rows are incomplete
- **THEN** 50 verdicts SHALL be set to `pass`, the 2 No Info rows SHALL remain without a stored verdict, and the 10 incomplete rows SHALL remain Neutral unless manually triaged

#### Scenario: Bulk action is idempotent

- **WHEN** the bulk action is invoked twice for the same active reviewer
- **THEN** the resulting active-reviewer verdict slice SHALL be identical between invocations

### Requirement: Stale Verdict Indicator

Rows whose stored verdict's `setAt` mtime does not match the current completion mtime of prior modules (Structural, ASL) SHALL render a "Stale" pill next to the SegmentedControl. In multi-reviewer mode, the table SHALL read only `staleVerdicts[activeReviewerId]`; another reviewer's staleness SHALL not be exposed. Toggling a stale row SHALL update only the active reviewer's verdict and set its `setAt` to the current prior-module completion mtime, clearing that reviewer-row staleness.

#### Scenario: Stale pill shown for mismatched mtime

- **WHEN** the current prior modules' completion mtime is `1700000060000` and the active reviewer's verdict has `setAt: 1700000000000`
- **THEN** the row SHALL render a pill labeled "Stale" adjacent to the Verdict SegmentedControl

#### Scenario: Toggling stale verdict clears staleness

- **WHEN** the user toggles a stale row from Pass to Fail on the active reviewer's tab and selects a failure reason
- **THEN** the active reviewer's stored verdict SHALL become Fail with that reason and the current prior-module completion mtime, and the Stale pill SHALL disappear on that tab

### Requirement: ASL run controls in the reviewer work list

QC Selection SHALL identify visits and numbered ASL runs and reuse reviewer-scoped Neutral/Pass/Fail, reason, notes and stale handling. Run reports SHALL open on the selected run. Visit metrics and logs SHALL be labeled as visit evidence. The existing bulk Pass action SHALL explicitly target visits only. Switching targets or reviewers SHALL NOT leak or discard pending edits.

#### Scenario: Explicitly fail a single run

- **WHEN** the active reviewer opens run 2 under a visit, reviews its report and records Fail with a reason
- **THEN** run 2 SHALL display that Fail for this reviewer, while the other run, the visit and other reviewers SHALL retain their own values.

#### Scenario: Placeholder runs and duplicate files

- **WHEN** an empty `perf/` directory has a fallback run or two actual ASL files map to the same canonical run
- **THEN** the fallback SHALL generate zero run controls and the two physical files SHALL generate exactly one run control.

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
