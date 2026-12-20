# verdict-resolution Specification

## Purpose

Defines the conditional Verdict Resolution step that appears when multiple reviewers' verdicts disagree. The step presents disagreements side-by-side, provides quick-access viewers for images/metrics/logs, and requires all disagreements to be resolved before proceeding to Preview & Export.

## Requirements

### Requirement: Disagreement Computation

For each eligible current visit or ASL run rated by all registered reviewers, the manifest SHALL compare original Pass/Fail statuses. A mix of Pass and Fail SHALL yield one disagreement identifying the visit, optional run and each reviewer's original verdict. Neutral, No Info, absent units and unregistered reviewers SHALL NOT generate disagreements.

#### Scenario: Reviewer verdicts are compared before resolution

- **WHEN** reviewers agree on a visit, fail run 1 with different reasons, and split Pass/Fail on run 2
- **THEN** only run 2 SHALL need resolution; the row SHALL show the original ratings, reasons and notes for run 2 and its ASL report SHALL open for run 2.

#### Scenario: Pass vs Fail is a disagreement

- **WHEN** two registered reviewers pass and fail the same unit respectively
- **THEN** that unit SHALL appear once with both original verdicts.

#### Scenario: Same status with different reasons is NOT a disagreement

- **WHEN** two reviewers fail a unit for different reasons
- **THEN** their distinct reasons SHALL survive without requiring resolution.

#### Scenario: Three reviewers with mixed verdicts

- **WHEN** one of three complete original visit verdicts differs from the other two
- **THEN** exactly one visit disagreement SHALL appear regardless of the number of runs in the visit.

#### Scenario: Unanimous agreement excluded

- **WHEN** all original statuses agree on the unit
- **THEN** that unit SHALL NOT appear in the disagreement list.

### Requirement: Conditional Resolution Step

The stepper SHALL show Verdict Resolution between QC Selection and Preview & Export exactly when there is at least one disagreement on an eligible visit or run; its label SHALL show the combined count of disagreeing units. It SHALL reevaluate after changes to originals or eligibility. All-unanimous reviews and single-reviewer projects SHALL skip the step.

#### Scenario: Resolution step shown when disagreements exist

- **WHEN** reviewers disagree on one visit and two ASL runs
- **THEN** the stepper SHALL show **Verdict Resolution (3)**.

#### Scenario: Resolution step skipped when unanimous

- **WHEN** all eligible units are completely rated and unanimous
- **THEN** QC Selection SHALL lead directly to Preview & Export.

#### Scenario: Resolution step appears after re-evaluation

- **WHEN** all visit verdicts are unanimous but an accepted change introduces a run disagreement
- **THEN** the resolution step SHALL appear with that run and preview SHALL require its adjudication; restoring unanimity SHALL remove that requirement.

### Requirement: Resolution DataTable

Verdict Resolution SHALL list every disagreement with reviewer statuses, final verdict controls, and full-label quick actions, preserving specified column sizing and narrow-window access.

#### Scenario: Disagreeing subject-sessions are presented for resolution

- **WHEN** the resolution table renders at normal or constrained width
- **THEN** columns, controls, widths, wrapping, and scrolling SHALL follow these rules:

The Verdict Resolution step SHALL render a `DataTable` with one row per disagreeing visit or ASL run. The table SHALL contain the following columns:

1. **Subject** — the subject identifier from the inventory and the row's visit or numbered ASL run label.
2. **Session** — the visit identifier from the inventory (ExploreASL Visit).
3. **Reviewer N columns** — one column per reviewer, each displaying that reviewer's verdict `status` with a visual indicator (✅ Pass / ❌ Fail) and, when status is `"fail"`, the `reason` displayed beneath.
4. **Final Verdict** — a `SegmentedControl` with `Pass` / `Fail` options plus a reason `Select` (shown when Fail is selected) and an optional notes `TextInput` for resolution rationale.
5. **Actions** — quick-access action buttons (see Resolution Quick-Access Actions requirement).

The table SHALL prioritize width according to column content. Subject SHALL use width `140`, Session SHALL use width `90`, each reviewer column SHALL use width `150`, Final Verdict SHALL use width `320`, and Actions SHALL use responsive width `30%`. The Actions group SHALL wrap when its cell becomes constrained so every action retains its full label rather than being clipped. At widths below the table's practical minimum, horizontal scrolling MAY expose columns while action labels remain intact.

#### Scenario: Table renders all disagreements

- **WHEN** 7 disagreements exist across the current visits and ASL runs
- **THEN** the Resolution DataTable SHALL render exactly 7 rows, one per disagreeing unit

#### Scenario: Reviewer columns show individual verdicts

- **WHEN** the table renders a row for `"sub-01_01"` where Reviewer 1 has Pass and Reviewer 2 has Fail with reason "motion"
- **THEN** the Reviewer 1 column SHALL display "✅ Pass" and the Reviewer 2 column SHALL display "❌ Fail" with "motion" shown beneath

#### Scenario: Final verdict SegmentedControl defaults to unset

- **WHEN** a disagreement row has not yet been resolved
- **THEN** the Final Verdict column's SegmentedControl SHALL have no segment selected (or a distinct "Unresolved" state) and the row SHALL be visually distinguished as pending resolution

#### Scenario: Desktop layout prioritizes verdict and action content

- **WHEN** the Resolution DataTable is displayed at standard desktop width with two reviewers
- **THEN** Subject, Session, and reviewer columns SHALL remain compact, Final Verdict SHALL have sufficient space for its controls, and all three action labels SHALL appear in full on one line when space permits

#### Scenario: Constrained action column wraps without clipping

- **WHEN** the available table width constrains the Actions column
- **THEN** the action buttons SHALL wrap onto additional lines as needed, the row SHALL grow vertically, and the labels "View Images/Reports", "QC Metrics", and "View Logs" SHALL remain fully readable

### Requirement: Resolution Quick-Access Actions

Each disagreement row SHALL offer existing image/report and log viewers plus an accessibly labeled QC-metrics popover containing the specified subject-session measurements.

#### Scenario: A resolver inspects supporting subject-session evidence

- **WHEN** quick-access actions are displayed or selected
- **THEN** labels, viewers, and QC metric values SHALL follow these rules:

Each row in the Resolution DataTable SHALL provide three quick-access action buttons:

1. **View Images/Reports** — SHALL open the existing `ReportViewerModal` for the subjectSession, allowing the resolver to review QC images (CBF maps, structural overlays, etc.).
2. **QC Metrics** — SHALL use the accessible label `"View QC metrics for <subjectSession>"` and open a popover displaying the subjectSession's QC metric values: coverage percentage, Spatial Coefficient of Variation, motion (max across runs in mm RMS), and motion exclusion percentage.
3. **View Logs** — SHALL open the existing `LogViewerModal` for the subjectSession, allowing the resolver to inspect processing logs.

#### Scenario: View Images/Reports button opens ReportViewerModal

- **WHEN** the user clicks the "View Images/Reports" button on a disagreement row for `"sub-01_01"`
- **THEN** the `ReportViewerModal` SHALL open with the QC reports for `"sub-01_01"` pre-loaded

#### Scenario: QC Metrics popover displays values

- **WHEN** the user clicks the visible "QC Metrics" button with accessible label "View QC metrics for sub-01_01" on a disagreement row whose QC outputs report coverage 78.2%, SpatialCoV 0.42, motion 1.3 mm, motion exclusion 5%
- **THEN** a popover SHALL display a table with rows: Coverage: 78.2%, SpatialCoV: 0.42, Max Motion: 1.3 mm RMS, Motion Exclusion: 5%

#### Scenario: View Logs button opens LogViewerModal

- **WHEN** the user clicks the "View Logs" button on a disagreement row for `"sub-01_01"`
- **THEN** the `LogViewerModal` SHALL open with the processing log for `"sub-01_01"` pre-loaded

### Requirement: Resolved Verdict Storage

The visit resolution map SHALL retain its existing keys and values. Run resolutions SHALL be stored separately by visit and canonical run with the same validated verdict representation, native evidence timestamp and autosave. No resolver identity SHALL be recorded. Replacing an adjudication SHALL affect only that unit. Any accepted change to the unit's original rating SHALL invalidate that unit's prior resolution. Reducing the reviewer registry to one SHALL clear both resolution maps.

#### Scenario: Setting a resolved verdict persists correctly

- **WHEN** a resolver explicitly fails a run and enters its reason and notes
- **THEN** only that unit's adjudication SHALL acquire those values and the parent visit's evidence reference.

#### Scenario: Resolved verdict overwrites previous resolution

- **WHEN** a resolver changes a final verdict for one unit
- **THEN** the previous adjudication of that unit alone SHALL be replaced.

#### Scenario: Resolved verdicts cleared on revert to single-reviewer

- **WHEN** reviewer removal leaves one registered reviewer
- **THEN** all run and visit adjudications SHALL be cleared.

#### Scenario: Resolved verdict survives save and reload

- **WHEN** a run conflict is resolved as Fail with reason and notes and the project reopens
- **THEN** the run adjudication SHALL retain those values without overwriting originals or another unit's adjudication.

### Requirement: Resolution Gate For Preview

Preview advancement SHALL require stored resolutions for every current disagreement and complete drafts, with live gate reevaluation, explanatory tooltip, and a separate remaining-resolution count.

#### Scenario: Resolution state changes before Preview

- **WHEN** a disagreement is resolved or a review draft remains incomplete
- **THEN** Next readiness, tooltip, and resolution status SHALL follow these rules:

The stepper's "Next" button on the Verdict Resolution step (proceeding to Preview & Export) SHALL be disabled whenever a disagreeing visit or run lacks its own stored resolution or a review draft is incomplete. The gate SHALL be re-evaluated on every resolution change. The button tooltip SHALL read "Resolve every current reviewer disagreement before previewing the manifest". A separate status above the table SHALL show the number of disagreements without stored resolutions, or "All disagreements resolved" when none remain.

#### Scenario: Next disabled with unresolved disagreements

- **WHEN** 7 disagreements exist and only 5 have stored resolutions
- **THEN** the "Next" button SHALL be disabled with tooltip "Resolve every current reviewer disagreement before previewing the manifest", and the status above the table SHALL read "2 disagreements remaining"

#### Scenario: Next enabled when all disagreements resolved

- **WHEN** all 7 disagreements have stored resolutions
- **THEN** the "Next" button SHALL be enabled and the status above the table SHALL read "All disagreements resolved"

#### Scenario: Changing a verdict in QC Selection re-evaluates gate

- **WHEN** the user navigates back to QC Selection, changes a verdict that creates a new disagreement, and returns to Verdict Resolution
- **THEN** the new disagreement SHALL appear in the DataTable, it SHALL lack a resolved verdict, and the "Next" button SHALL be disabled until resolved

### Requirement: Bulk Resolution Actions

The Verdict Resolution step SHALL provide a bulk resolution button labeled "Resolve all as <reviewer label>" for each reviewer in the registry. Clicking a bulk resolution button SHALL copy the specified reviewer's verdict to each unresolved visit or run disagreement without a pending draft. Already-resolved disagreements SHALL NOT be overwritten by the bulk action.

#### Scenario: Bulk resolve as Reviewer 1

- **WHEN** 7 disagreements exist (all unresolved) and the user clicks "Resolve all as Reviewer 1"
- **THEN** all 7 stored resolutions SHALL match Reviewer 1's verdicts (`status`, `reason`, `notes` copied from Reviewer 1's verdict; `setAt` set to current prior-module mtime)

#### Scenario: Bulk resolve skips already-resolved items

- **WHEN** 7 disagreements exist, 3 are already resolved, and the user clicks "Resolve all as Reviewer 2"
- **THEN** the 4 unresolved disagreements SHALL be set to match Reviewer 2's verdicts; the 3 previously resolved disagreements SHALL retain their existing resolutions

#### Scenario: Bulk resolve enables Next button

- **WHEN** all disagreements are unresolved and the user clicks "Resolve all as Reviewer 1"
- **THEN** the "Next" button SHALL become enabled immediately after the bulk action completes

### Requirement: Resolution controls operate on the identified unit

The resolution list SHALL label each conflict as a visit or numbered ASL run and use inventory identities for subject and session. The existing controls, draft behavior, reason validation, quick actions, remaining count and Next gate SHALL operate on the complete unit identity. Bulk resolution SHALL copy originals into each unresolved unit independently, skipping accepted resolutions and explicit pending drafts. Visit evidence shown for a run SHALL be identified as visit-level.

#### Scenario: A sibling decision does not resolve a run

- **WHEN** visit and run 2 both have conflicts, but only the visit has a stored resolution
- **THEN** exactly one disagreement SHALL remain pending and preview SHALL remain blocked until run 2 is resolved without unfinished drafts; bulk resolution SHALL preserve the visit decision.
