## Context

See `proposal.md` for motivation and the two delta specs for acceptance behavior.

Observed starting points:

- `src/components/visualization/ChartPanel.tsx:110–118,455–510` chooses scatter for continuous X/Y and swarm for categorical X; data loading, filtering, tooltips, and node outlines already live in this component.
- Dirty user work at `ChartPanel.tsx:194–224,406–424` already resolves saved category order, stable palette positions, and independent selected/pinned outlines. The right-axis toggle and its margin are also present. These are baseline requirements, not superseded code.
- `src/lib/tsvUtils.ts:45–101` transforms every valid row into a scan-specific marker; its only production caller is ChartPanel. `visualizationStore.ts:197–225` reads accepted project settings and sends persisted edits through the existing project lifecycle.
- `src-tauri/src/visualization/stats.rs:194–253,290–303` derives GUI Subject from the participant prefix, GUI Session from the participant suffix (ExploreASL Visit), and GUI Run from TSV `session` (ExploreASL Session). Raw `participant_id` includes the visit and is not the Subject grouping key.
- `stats.rs:153–154` marks qCBF LongitudinalTimePoint ordinal. The existing mock TSV contains repeated subjects over time (`test/fixtures/derivatives/ExploreASL/Population/Stats/mean_qCBF_mock.tsv:3–10`), but does not establish a missing-visit or duplicate-X policy.
- `node_modules/@nivo/scatterplot/dist/types/types.d.ts:58–68,123–126` supports custom Canvas layers receiving computed nodes. The installed swarm Canvas runtime dispatches built-in string layers only; its shared SVG-like types do not provide a usable custom Canvas layer seam.
- The installed `@nivo/scales` `ScalePointSpec` exposes only `type: "point"`, not an explicit ordered domain. A render-only numeric rank mapping avoids mutating library scales or depending on their inferred category order.

The user explicitly approved bridging observed gaps and suppressing lines only for ambiguous duplicate-X groups. This phase writes planning/specification files only; implementation remains unstarted.

## Goals / Non-Goals

**Goals**

- Extend the existing chart, accepted settings, and scan-point flow without a new controller, cache, command, chart library, or lifecycle owner.
- Keep the default automatic presentation byte-for-byte compatible in behavior when connections are off.
- Keep geometric preparation, eligibility, and Canvas drawing small enough to remain local to ChartPanel.

**Non-Goals**

- Chart-type selection, regression, interpolation of values, aggregation, composite grouping, Run selectors, line legends, configurable gap policies, or inference that repeated categories are temporal.
- Changing the join contract, raw identifier parsing, source invalidation architecture, NIfTI loading, or existing overlap/hit-testing behavior.
- A broad visualization restyle, dependency cleanup, unrelated help corrections, or expanding the test suite to mirror every spec scenario.

## Decisions

### One optional intent in the accepted project configuration

Add `VisualizationConfig.connect_by: Option<String>` with the existing optional-field serialization convention and regenerate bindings with `pnpm bindings:generate`. The effective UI default is None; it must not write defaults merely by rendering. `setConnectBy` uses the existing `editVisualization` path, clearing the optional field for None. Do not place grouping in Color by or create a component-local persisted copy. Existing contract invalidation already replaces dependent settings; include the new field in that reset scope by retaining this existing path.

Extend ChartPoint with one optional grouping value and extend `transformToChartData` with an optional trailing grouping-column argument, preserving existing callers and missing-value rules. Any non-excluded inspected column is valid for explicit grouping, including continuous columns. Request the chosen column through `readDataColumns` only when it is valid and not already requested; identifiers already returned by the backend remain usable. Group by exact non-missing strings returned by this existing read path, regardless of column type, without numeric coercion, rounding, proximity matching, binning, or column-type changes. Missing grouping values produce unconnected points, not an Unknown trajectory. Do not clear selection or pin when only connection intent changes. During asynchronous changes, withhold connections based on a previous column until the new grouping values arrive; retain the existing project-lease/cancellation checks.

Alternatives rejected:

1. Component-local grouping state: loses restore/autosave and creates competing authority.
2. Coupling grouping to color series or adding it as a chart-type setting: changes independent Color by behavior and exposes the terminology the product intentionally avoids.

### Existing scatter Canvas, with render-only ordinal ranks

Derive connection eligibility after existing exclusions and domain filters. Use `Map`/`Set` grouping and duplicate detection, sorting each eligible group by numeric X or resolved ordinal rank. A single duplicate X suppresses that group's entire polyline. Singletons and missing groups keep their markers. Segments connect successive visible observations, including gaps; no placeholders or arithmetic Y values are produced.

When at least one group is eligible and X/Y types permit connections, reuse `ResponsiveScatterPlotCanvas`. For ordinal X, map visible resolved levels to consecutive numeric ranks in render data, set explicit integer ticks with original labels, and retain original X in the render datum for tooltips. Do not overwrite `chartData`, scan IDs, or original measurement values. Continuous X keeps the existing linear scale and real distances. Reuse the existing resolved category order, including its pre-filter append rule, rather than implementing another ordering authority.

Insert one Canvas connection layer before nodes, after grid/axes. Draw using Nivo's computed pixel nodes, grouped by the connection value rather than color series. Use a quiet neutral, theme-aware stroke so lines do not imply extra categories or compete with markers. Leave marker fill colors, node drawing, mesh click handling, tooltips, Y scaling, both Y-axis preferences, and indicator preferences on their existing paths. The layer must save/restore Canvas state and must not receive click behavior.

Alternatives rejected:

1. A swarm Canvas custom layer or SVG overlay: the former is unsupported at runtime, while the latter duplicates geometry and conflicts with the canvas-only contract.
2. A new line-chart renderer/library: duplicates point interactions/preferences and adds dependency or migration work for an already available Canvas seam.
3. Mutating an inferred point scale's domain: relies on library timing and implicit domain order instead of the authoritative saved resolved levels.

### Conservative guidance, not automatic interpretation

Keep the grouping choice when nominal X, a missing/excluded column, or insufficient unambiguous observations prevents connections. Fall back to the existing automatic plot with a short reason; existing empty/unsupported states take priority. Mixed data use connected rendering for eligible groups and ordinary markers for the others. Evaluate duplicate X on currently visible measurements, not hidden rows; explicit filtering can therefore change group eligibility.

Place the connection control with the existing axis controls in `AxisAssignment.tsx`; list all non-excluded inspected columns while keeping Color by categorical. The active caption and the Subject suggestion can live in ChartPanel beside the plotted-count/key copy, where visible observations already exist. The suggestion uses inspected qCBF metadata (`source`, `originalName`, and identifier flag), including actual suffixed column names after joins, not just a matching label. Limit it to ordinal qCBF LongitudinalTimePoint X with continuous Y, no chosen grouping, and an eligible repeated qCBF Subject group. Its action calls the same setter as the dropdown. Generic ordinal or continuous X still supports explicit connections but receives no guessed temporal suggestion.

Caption wording uses "across time points" only when the X metadata actually identifies time points; other explicit groupings describe the selected X order. An unavailable saved column can be named in guidance without adding it as an eligible dropdown option. No hidden type coercion, automatic clearing, or replacement grouping.

Alternatives rejected:

1. Infer connections or suggest them for any repeated/named numeric column: mistakes age, site codes, or arbitrary categories for longitudinal intent.
2. Omit the suggestion entirely: does not meet the accepted lightweight discoverability requirement.

## Risks / Trade-offs

- **Render-only ordinal ranks could leak into tooltips or viewer identity** → Keep original X and all scan fields on the render datum; reuse shared marker handlers and assert the original values/ID in the connected example.
- **Grouping changes could temporarily reuse stale values** → Withhold stale connections until the requested grouping is available, without clearing selection/pin; keep the existing lease and async cancellation boundary.
- **Color series could accidentally become connection groups** → Group computed nodes by the independent grouping value and keep neutral lines; retain existing palette construction unchanged.
- **Dense or coincident measurements can overlap** → Preserve every original marker and existing hit-testing; do not introduce jitter, synthetic coordinates in stored data, or aggregation. Overlap handling beyond the current renderer is outside this change.
- **All lines may disappear after filtering or duplicate detection** → Explain the reason and retain the automatic chart and saved intent; unaffected eligible groups remain connected.
- **Canonical specs describe planned behavior before runtime is changed** → Mark the change planning-only and keep every implementation checkbox unchecked until the separate authorized implementation/review workflow completes.
- **Dirty user work could be lost or mechanically rewritten** → Re-read current diffs before implementation; preserve indicators, right-axis, ordering, help, and their tests. Scoped formatting only; unrelated failures escalate without authorizing edits.

## Single Authority & Retirement Plan

The accepted `uiState.dataVis.connectBy` is the sole owner of persisted connection intent. Existing project edits/autosave remain the sole persistence owner. ChartPanel derives effective eligibility, ordered geometry, caption, and suggestion from the accepted intent and current rows; no second mode switch or grouping store survives. `levelOrderings` and existing inspection/encounter resolution remain the sole category-order authority. Original ChartPoint scan identity remains the sole bridge to the viewer.

No module, command, or whole requirement is retired. Automatic swarm/scatter and explicitly connected markers are deliberate presentations of one chart, not fallback adapters. Both deltas include the canonical audit under `REMOVED Requirements` and explicitly identify no whole requirement deletion.

### Retirement Matrix

| Superseded Component / Symbol                                                           | Replacement                                                                                                | Deletion Group     | Zero-Caller Verification Method                                                                         |
| :-------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- | :----------------- | :------------------------------------------------------------------------------------------------------ |
| Unconditional `isScatter` render decision at `ChartPanel.tsx:117,455`                   | One effective decision including connection eligibility, retaining automatic scatter as the default branch | Group 1, task 1.22 | Inspect both render branches; grep for competing connection-mode state or a second renderer owner       |
| Three-controls-only / axes-only guidance in `PageHelpButton.tsx` and LevelOrdering copy | Plain connection intent and the same saved-order contract                                                  | Group 1, task 1.26 | Inspect touched visualization guidance; search for newly stale unconditional automatic-chart assertions |
| Whole test files or obsolete behavior suites                                            | None; baseline invariants survive                                                                          | No deletion        | Preserve all existing regression cases; no whole-file removal is authorized                             |

## Behavioral Test Migration

Inventory grounded in the current dirty tree; implementer must confirm it before any test edit:

| Existing coverage                                                                                                                              | Surviving invariant / disposition                                                                  | Requirement mapping                                      |
| :--------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------- | :------------------------------------------------------- |
| `ChartPanel.test.tsx`: lifecycle rejection, empty/unsupported states, scatter rendering, exact filter bounds                                   | **Preserve**; default behavior and stale-project safety remain                                     | Chart Type Selection; existing empty/filter requirements |
| Dirty ChartPanel right-axis and independent indicator cases                                                                                    | **Preserve**; do not delete or replace with connection tests                                       | Optional right Y-axis; Configurable datapoint indicators |
| Dirty ChartPanel saved swarm order/stable color-order cases                                                                                    | **Preserve**; append only equivalent assertions when needed, not new permutations                  | Color-By Grouping; Level Ordering                        |
| `AxisAssignment.test.tsx`: inspected controls, type restrictions, excluded columns                                                             | **Migrate** only count/layout assertions that assume three controls; preserve filtering assertions | Axis Assignment UI; Explicit Measurement Connections     |
| `tsvUtils.test.ts`: row transformation, missing axes, composite scan ID, independent color value                                               | **Preserve**; equivalent field-shape assertions can be extended without new cases                  | Chart Data Transformation                                |
| `visualizationStore.test.ts`: accepted edits/defaults/reset; project persistence `canonical_project_bytes_survive_create_open_save_and_reopen` | **Preserve**; reuse existing edit/round-trip invariants for the optional field                     | Connection Grouping Persistence                          |
| `SettingsDrawer.test.tsx`, `VisualizeStep.test.tsx`, NIfTI viewer tests                                                                        | **Preserve unchanged** unless directly required; no new comparison/indicator permutations          | Existing preferences, pinning, and viewer selection      |

No existing case is classified Delete or Consolidate: no surviving behavior is retired. Do not maintain case count as a goal; preserve its invariants.

**Hard budget:** at most **two distinct new behavioral cases total**, including cases/table rows introduced inside existing tests, and no more than **150 newly introduced feature-test lines**, plus the user-approved **five formatting-only added lines** in `src-tauri/crates/execution-runtime/tests/fs_safety.rs` and **five relocated existing persistence save/read assertion lines** in `src-tauri/src/project/tests/persistence.rs` (**160 total added diff lines**). The relocation has zero net line growth and closes the already-approved Connection Grouping Persistence disk-round-trip boundary; it is not a third case or suite expansion. These two exceptions add no new test logic, assertions, or behavioral cases. Zero new test files, fixture data, helper abstractions, frameworks, or whole-file deletions. Equivalent schema/default assertions reuse current cases; extensions cannot hide a third behavioral scenario.

Separately approved mechanical gate fixes are limited to formatting the ten skill files named in Group 1 evidence, the behavior-equivalent `is_link_or_reparse` boolean simplification, direct iteration in journal prepare, and that native safety-test formatting; they do not authorize product behavior, architecture, or runtime-support changes.

The two missing boundaries are:

1. **Observed-trajectory rendering**: one mounted-chart example with an eligible gapped group, a duplicate-X group, and missing-group markers, using a continuous-typed numeric grouping column, saved ordinal X order, and independent colors; inspect the existing mocked Canvas layer and marker callbacks. A continuous-X transition in this same example checks real numeric order/distances without a new table row or separate test.
2. **Explicit opt-in lifecycle**: one existing-suite UI flow from None through the evidence-gated Subject action to the saved control/caption, then an unavailable nominal-X state and explicit None. Verify independent Color by and no silent selection/pin mutation; use current accepted-edit mocks rather than a new harness.

These are two cohesive examples, not a per-scenario matrix. If their smallest checks cannot fit this envelope, stop before test edits and ask the parent; never silently add cases. Use genuine RED/GREEN for these changed behaviors. Existing unchanged coverage uses baseline-GREEN/change/GREEN, never fabricated RED.

## Migration Plan

Canonical `data-vis-charting` and `data-vis-contract` are synchronized during planning at the user's request, while preserving pre-existing dirty additions. Delta blocks and matching canonical requirements must remain text-equivalent, so later archive/sync does not erase either feature.

One fresh implementer owns Group 1; one fresh independent read-only reviewer follows only after format, lint, typecheck, focused tests, and full `pnpm test` pass on the candidate-final tree. The parent alone maintains task completion/evidence. Reviewers never edit files. An additional correction/review cycle follows the configured bounded arbitration rules only if needed; no other numbered group is created.

Older files without the preference continue to use None. No project-version bump, backend data-loading change, dependency, or platform change is needed. Rollback is removal of the optional preference/connection presentation through an authorized code change, not a second runtime implementation. No material behavior question remains unresolved.
