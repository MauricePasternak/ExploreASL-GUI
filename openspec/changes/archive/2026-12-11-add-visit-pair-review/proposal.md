## Why

Two visits can each pass QC without being comparable: a shorter post-labeling delay, a different calibration, or a missing slice can change the apparent CBF difference. Today Visualization can pin two scans and Manifest can rate individual visits and runs, but neither records a reviewer's judgment about those two runs together.

## What Changes

- Add **Compare visits…** beside the chart's pin controls and on Manifest QC visit/run rows. Both open the same review dialog in place. Review two different visits of one subject, choosing one exact ASL run per visit.
- Show the source maps, bilateral **mean gray-matter CBF**, acquisition/QC evidence and gaps. Offer a linked, optional **ΔCBF** pane: compared minus reference, within the two runs' shared coverage, on a fixed ±20 mL/100 g/min display scale.
- Let a named reviewer explicitly save **Interpretable**, **Needs review**, or **Not comparable** with a reason, even when evidence is missing. **Needs review** is that reviewer's flag, not an assignment. A separate run target edits the existing Manifest run rating.
- Save one pair judgment per reviewer in `project.easl`. Swapping changes the numeric direction, not the record; retain the direction in which the note was written. If either run is reprocessed, preserve the decision and reason and show **Stale**.
- Pair reviews are optional. They do not affect completeness, adjudication, agreement, exclusions, export readiness or export contents. Explicit **run** ratings continue to have their normal Manifest effects.
- **Compatibility:** existing schema-v2 projects open without migration or empty pair fields being written. **BREAKING for downgrade only:** an older strict reader cannot open a file containing the new nonempty Manifest field. The current visit/run data and CSV/TSV schemas do not change.

## Capabilities

### New Capabilities

- `visit-pair-review`: Shared dialog, exact pair selection, bilateral measurement, acquisition evidence, paired-coverage subtraction, attribution and explicit review actions. [Feature requirements](specs/visit-pair-review/spec.md).

### Modified Capabilities

- [`data-vis-scan-comparison`](specs/data-vis-scan-comparison/spec.md): Keep the chart's two-canvas limit and transient state; launch the separate review dialog from its selected/pinned scans.
- [`data-vis-nifti-viewer`](specs/data-vis-nifti-viewer/spec.md): Serve the selected run's standard-space coverage mask using the existing native NIfTI protocol.
- [`manifest-qc-selection`](specs/manifest-qc-selection/spec.md): Open a comparison from a visit/run and reopen saved pairs on their reviewer's tab.
- [`manifest-verdicts`](specs/manifest-verdicts/spec.md): Own optional pair records, unordered uniqueness, authored note direction, persistence and two-run staleness.
- [`multi-reviewer-registry`](specs/multi-reviewer-registry/spec.md): Include pair-only records in the existing reviewer-removal confirmation and cleanup.

## Impact

Applies to BIDS-direct and converted projects. The affected surfaces are `ScanComparisonPanel`, `NiftiViewer`, the Manifest QC table/reviewer tabs, native Population/Stats and run evidence reads, and the existing typed project edit/autosave path. No new dependency, processing job or generated scientific output is needed.

The [standalone prototype and launch instructions](../../../notes/prototypes/README.md), [shared panel](../../../notes/prototypes/proposed/pair-review-shared-panel-1440x900.png) and [ΔCBF screenshot](../../../notes/prototypes/proposed/pair-review-delta-1440x900.png) are UX references. The [design](design.md#prototype-reference) maps all six screenshots and identifies where the production contract intentionally differs. The requirements are self-contained if the local prototype is unavailable.

## Superseded Systems & Retirement

- **Superseded production components / APIs:** None. The chart remains an exploratory workspace; Manifest remains the sole review authority.
- **Dual-path coexistence:** Forbidden in production. Do not ship the demo's fixture lookup, browser storage, synthetic mask, or a second verdict writer. Keep the standalone demo and its assets intact.
- **Target deletion scope:** None. The integration group verifies that the production build has no imports from the prototype.
