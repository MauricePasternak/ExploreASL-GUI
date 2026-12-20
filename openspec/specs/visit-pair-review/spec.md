# visit-pair-review Specification

## Purpose

Let a reviewer compare two visits of the same subject using the exact ASL runs, see what changed and what evidence is missing, and record whether that comparison is interpretable. [Manifest verdicts](../manifest-verdicts/spec.md#requirement-one-persistent-judgment-per-reviewer-and-unordered-run-pair) define pair identity, note direction and staleness; [QC Selection](../manifest-qc-selection/spec.md#requirement-saved-visit-comparisons-in-the-reviewers-work-list) defines saved comparisons and their separation from export.

The Baseline/Week 12 examples follow the standalone `notes/prototypes/pair-review/` walkthrough. `notes/prototypes/README.md` indexes its launch instructions and screenshots. The measurements, coverage and persistence rules below describe production behavior.

## Requirements

### Requirement: One dialog for two exact runs

**Compare visits…** from Visualization or Manifest QC Selection SHALL open the same accessible **Manifest · Compare visits** dialog over the initiating screen. It SHALL identify the subject and origin and offer labeled **Reference visit**, **Reference ASL run**, **Compared visit** and **Compared ASL run** selectors. The pair SHALL be two actual runs of one subject in different visits (GUI/BIDS Session = ExploreASL Visit; GUI/BIDS Run = ExploreASL Session).

#### Scenario: Choose a run without guessing

- **WHEN** a reviewer chooses a visit with exactly one acquired ASL run, or one with several and no explicit run selection
- **THEN** the sole run SHALL prefill in the first case; in the second the selector SHALL show **Choose run…** and that side SHALL remain incomplete.
- **AND** switching visits SHALL discard that side's previous run before prefilling; the opposite visit SHALL NOT be selectable. Processing placeholders SHALL NOT count as runs; chart filters or missing CBF maps SHALL NOT remove acquired runs. An incomplete side SHALL prevent pair save and subtraction.

#### Scenario: An acquired run has no Population output

- **WHEN** Week 12 has runs 01 and 02, only 02 has a qCBF map, and the reviewer selects 01
- **THEN** the panel SHALL retain Week 12 run 01, identify its unavailable map, and SHALL NOT show run 02's map, statistic or verdict in its place. Other available evidence SHALL remain usable.
- **AND** when a Population identifier cannot be matched unambiguously to the inventory, the panel SHALL report the unavailable association rather than infer it from a visit label, chronological order or a default run number.

#### Scenario: Return to the exact place of work

- **WHEN** the reviewer uses Back, Close or Escape
- **THEN** the dialog SHALL close without submitting drafts and return keyboard focus to the initiating control when it still exists. The underlying chart selection, pin, viewer settings, or Manifest tab, filters, page and scroll position SHALL be preserved as applicable.
- **AND** while open, focus SHALL stay within the labeled dialog; controls, readouts and unavailable reasons SHALL be accessible without relying on color. At narrow widths the panes SHALL stack or reflow without horizontal page scrolling.

### Requirement: Bilateral mean gray-matter headline

Both entry points SHALL show **Mean gray-matter CBF (both hemispheres)** in mL/100 g/min, regardless of the plotted Y variable. Both values SHALL come from exact participant/run rows of the same eligible Population/Stats mean-qCBF standard-space total-GM table, its original bilateral `Total_GM_B` column and compatible CBF units. The panel SHALL identify the table and column.

#### Scenario: Swapping changes the percentage denominator

- **WHEN** the two bilateral means are 54.0 at Baseline and 40.5 at Week 12
- **THEN** Baseline → Week 12 SHALL show 54.0 → 40.5, an absolute change of −13.5 and −25%; Week 12 → Baseline SHALL show 40.5 → 54.0, +13.5 and approximately +33%. The formulas SHALL be `compared − reference` and `100 × (compared − reference) / reference`, before display rounding.

#### Scenario: Preserve an available measure independently of map availability

- **WHEN** the exact stats rows exist but a map is unavailable
- **THEN** both means and their valid numeric change SHALL remain visible. Conversely, a missing, duplicate/ambiguous, or nonfinite row value SHALL show **—** for that side and for change, leaving the other value and usable maps visible.
- **AND** if both values are finite but the reference is zero, the absolute change SHALL remain visible and the percentage SHALL be unavailable rather than infinity or zero.

#### Scenario: A chart is showing a different scientific quantity

- **WHEN** the chart uses a median, CoV, external measurement or another ROI, or several eligible mean tables exist with no validated selection among them
- **THEN** the dialog SHALL default to the project's selected, validated eligible table, otherwise the sole eligible table. If several eligible tables exist, a picker beside the headline SHALL let reviewers choose one for this dialog without changing the chart configuration. With no unique choice or explicit selection, the headline SHALL explain that a table must be selected. Source paths and measurement details SHALL remain in the initially collapsed **Source runs and measurement** section. The dialog SHALL NOT pick the newest file or combine PVC variants.
- **AND** the plotted Y, an external column, an average of left and right columns or a mean computed from the displayed slice/map SHALL NOT substitute for the bilateral measure.

### Requirement: Acquisition and QC evidence without a verdict inference

The panel SHALL compare post-labeling delay (PLD), M0 calibration, scanner software, mean motion and coverage in Reference/Compared columns. **Source runs and measurement** SHALL identify both exact runs and available project-relative sources. Acquisition and QC differences SHALL inform, never set or restrict, a reviewer's interpretability choice.

#### Scenario: Run evidence differs from a visit summary

- **WHEN** an exact run has its own motion or coverage, lacks a field, or has conflicting source metadata
- **THEN** the panel SHALL use the acquired images' applicable metadata and exact-run QC, marking gaps or conflicts. It SHALL NOT borrow a group, sibling-run or external value. Any separately displayed visit-level QC SHALL be labeled as visit evidence.

#### Scenario: Delay differs and acquisition details are incomplete

- **WHEN** PLD is 1.8 s versus 1.5 s, M0 is missing on one side, and scanner software matches
- **THEN** the panel SHALL identify a 300 ms shorter delay in the compared run, show the missing M0 as **Not recorded**, and keep the matching scanner software visible. Swapping SHALL reverse the delay wording.
- **AND** a multi-delay acquisition SHALL retain its sequence of delays; the panel SHALL NOT present the first delay as the entire protocol or invent a single difference between unlike schedules.

### Requirement: Optional linked signed difference in Population space

The dialog SHALL initially show the two exact standard-MNI-space Population qCBF sources with a shared source display window. **Show ΔCBF map** SHALL be off by default. When enabled, the third pane SHALL show **compared minus reference** using each image's NIfTI scaling, only at finite voxels inside both run-specific coverage masks. The viewer SHALL NOT register, resample or write a derived NIfTI.

#### Scenario: Same MNI label, different voxel grid

- **WHEN** a reviewer requests subtraction
- **THEN** the two scalar 3D maps and their two standard-space masks SHALL match in spatial dimensions, known physical units and voxel-to-world mapping, including orientation, spacing and origin. A translated or reversed grid SHALL NOT qualify simply because its dimensions and MNI label match.

#### Scenario: Read a signed voxel in either direction

- **WHEN** the linked crosshair is on a covered voxel with scaled reference 48.8 and compared 38.4
- **THEN** the difference readout SHALL show 48.8 → 38.4, Δ −10.4 mL/100 g/min. Swapping SHALL show 38.4 → 48.8, Δ +10.4 at the same world position.
- **AND** crosshair and 2D pan/zoom navigation from any loaded pane SHALL address the same world coordinates in the others. Negative SHALL be blue, positive red, and zero neutral; the in-viewer colorbar SHALL show the fixed **−20 to +20 mL/100 g/min** scale when colorbars are enabled. A true difference of +36 SHALL saturate the color but read +36.
- **AND** a compatible reference visit's Population rT1 SHALL provide grayscale context when available. If that background is unavailable or mismatched, the valid difference SHALL remain viewable on a neutral background; anatomical intensity SHALL NOT define coverage.

#### Scenario: A zero-filled missing slice and a real zero

- **WHEN** one run has a slice outside its acquisition mask that is stored as zeros, but a different voxel inside both masks has reference 10 and compared 0
- **THEN** the missing slice SHALL have no difference color or numeric difference and SHALL read **Outside paired coverage**. The covered voxel SHALL read −10. A nonfinite input SHALL likewise yield no paired measurement, not zero change.
- **AND** a negative measured CBF inside both masks SHALL remain valid. Neither a template brain mask, a coverage percentage nor a CBF-zero test SHALL establish run-specific voxel coverage.

#### Scenario: Subtraction is unavailable

- **WHEN** a required image or mask is missing, unreadable, on an incompatible grid, or has no finite paired overlap, or a required viewer loses its graphics context
- **THEN** the panel SHALL remove any previous difference image and readout and identify the reason. Healthy source panes, available bilateral means, acquisition details and review actions SHALL remain usable. Inspection SHALL NOT require a reviewer.
- **AND** pending loads for a previous pair or closed/replaced project SHALL NOT populate the current panel. Closing or switching off the overlay SHALL release its viewer resources.

### Requirement: Explicit reviewer and separate review targets

Manifest SHALL supply the initiating reviewer; Visualization SHALL use the sole reviewer or start with no reviewer on every multi-reviewer opening. **Review target** SHALL default to **Visit pair** and also offer **Reference ASL run** and **Compared ASL run**. Only **Save as {reviewer}** SHALL submit a draft for the explicitly identified reviewer and target.

#### Scenario: Open from the chart without borrowing another reviewer's identity

- **WHEN** Reviewer 2 was last active in a multi-reviewer Manifest and a comparison opens from Visualization
- **THEN** **Record decision as** SHALL be blank; maps and evidence including ΔCBF SHALL be usable, with no reviewer's visit QC, run verdict, pair choice or note shown or editable. Choosing Reviewer 1 SHALL reveal only Reviewer 1's review state and leave the Manifest tab on Reviewer 2.
- **AND** when just one reviewer is registered, the dialog SHALL use and name that reviewer without asking again. If the current project's access guards do not allow Manifest writes, inspection SHALL NOT bypass those guards.

#### Scenario: A judgment can be saved without a subtraction

- **WHEN** both real runs are identified, one map is missing, the PLDs differ and both visits are marked Pass
- **THEN** the reviewer SHALL still be able to explicitly choose **Interpretable**, **Needs review** or **Not comparable**. Every choice SHALL require a nonblank reason of at most 500 Unicode characters after trimming. Neither visit Pass nor missing evidence SHALL choose a default.
- **AND** **Needs review** SHALL record this reviewer's flag and reason for the pair without assigning another reviewer.

#### Scenario: Local attribution, drafts and explicit saves

- **WHEN** a reviewer changes reviewer, pair, or review target while editing
- **THEN** switching SHALL neither submit a draft nor transfer it. A different pair or reviewer SHALL load their own saved pair decision or a blank form, as in the demo. Existing Manifest run drafts SHALL retain their reviewer/unit isolation and protection. Closing without Save SHALL leave accepted records and the originating screen's pending edits untouched.
- **AND** an unaccepted or failed submission SHALL NOT be reported as saved; the scoped draft and an actionable error SHALL remain available.

#### Scenario: Rate only the run

- **WHEN** the reviewer explicitly fails the compared run with an existing Manifest fail reason
- **THEN** only that reviewer's verdict for that run and its ordinary same-run resolution/readiness effects SHALL change. The pair judgment, visit, sibling runs and other reviewers SHALL be untouched. A **No Info** run SHALL remain read-only under the existing Manifest rules even when its pair can be discussed.
- **AND** either run target SHALL use its existing eligibility, reason, notes and Neutral/clear semantics; visit QC SHALL be displayed separately from run and pair judgments.
