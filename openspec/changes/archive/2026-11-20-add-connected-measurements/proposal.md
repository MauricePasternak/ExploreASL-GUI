## Why

The current chart automatically chooses scatter or swarm rendering, but cannot follow an individual's measurements across time points. Users need to express "connect these measurements by Subject" without learning chart-type terminology or confusing connections with color categories.

## What Changes

- Keep today's automatic renderer when connections are off; add an independent, persisted **Connect measurements by** control with **None** as its default.
- Selecting any non-excluded inspected grouping column, including continuous columns, enables connected markers for ordinal or continuous X and continuous Y. Grouping compares exact non-missing returned strings without numeric coercion, rounding, proximity matching, binning, or column-type changes. Ordinal positions use the saved resolved level order at equal spacing; continuous positions retain numeric distances.
- Connect successive observed measurements, including across missing visits, without estimates, aggregation, regression, or statistical claims.
- Keep every marker; suppress lines only for a group with multiple measurements at the same X, with an explanation. Do not silently choose or split GUI Runs (ExploreASL Sessions).
- Explain active connections with a plain caption. Offer an explicit **Connect by Subject** suggestion only when actual repeated Subject measurements and suitable time-point X provide evidence; never activate it automatically.
- Retain the automatic plot with clear guidance when nominal X, unavailable grouping, or insufficient unambiguous observations prevent connections.
- Preserve point identity, viewer clicks, tooltips, level ordering, colors, indicators, and saved preferences.
- **Breaking changes: none.** Existing projects omit the optional connection preference and retain their current rendering.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `data-vis-charting`: Explicit connection intent, automatic rendering transitions, observed-measurement connections, availability explanations, and opt-in Subject guidance.
- `data-vis-contract`: Optional grouping persistence, preservation of grouping values and scan identity, and ordinal ordering for connected markers without statistical inference.

## Impact

- Frontend: `AxisAssignment.tsx`, `ChartPanel.tsx`, `visualizationStore.ts`, `tsvUtils.ts`, and narrowly scoped visualization help/layout copy where needed.
- Persistence: optional `VisualizationConfig.connectBy` in the Rust project model and regenerated TypeScript bindings, through existing accepted project edits/autosave. No new IPC command.
- Tests: preserve existing cases; extend existing assertions where equivalent. At most two distinct new behavioral cases total, no new test files, fixtures, or helper abstractions.
- Dependencies/platforms: unchanged. Reuse the installed scatterplot Canvas custom-layer API; retain the existing swarm renderer for automatic categorical plots.
- Planning only in this phase: synchronize the two in-scope canonical specs without implementing their new behavior. The separate implementation phase requires user authorization.

## Superseded Systems & Retirement

- **Superseded components / APIs**: None. Existing renderers, scan identity, project edit lifecycle, and IPC remain authoritative.
- **Superseded assumptions**: Exactly three axis-area controls; axis types alone always select the renderer. Amend these requirements in place, preserving their default behavior.
- **Dual-path coexistence**: Forbidden for duplicate connection logic or preference authority. Automatic and explicitly connected presentations are intentional states of one chart, not competing implementations.
- **Target deletion scope**: No module or command retirement. Group 1 replaces the unconditional renderer predicate and stale three-control/chart-only copy at their existing sites, with no legacy adapter.
