## MODIFIED Requirements

### Requirement: Bounded companion modes

Visualize SHALL offer Off (default), Structural and Pinned modes. The primary pane SHALL show selected qCBF; Structural SHALL show its rT1 and Pinned the pinned qCBF. The inline chart SHALL have at most two single-volume canvases without overlays. Headers SHALL identify modality, Subject, Session and applicable Run. Narrow layouts SHALL stack panes with accessible controls and distinct test identifiers.

#### Scenario: Inspect anatomy

- **WHEN** Structural is selected for `sub-01_1`, Run `ASL_1`
- **THEN** primary qCBF SHALL remain visible beside or above `rT1_sub-01_1`, without loading another subject's anatomy

#### Scenario: Hide companion

- **WHEN** Off is selected
- **THEN** the companion canvas SHALL be released and the primary pane SHALL retain its scan and navigation

#### Scenario: Resize comparison workspace

- **WHEN** available content width changes, including after navigation expansion
- **THEN** wide layouts SHALL give the comparison pair more width than the chart; intermediate layouts SHALL place the chart above paired viewers; narrow comparison containers SHALL stack viewers without horizontal overflow or recreating them
- **AND** short windows SHALL allow vertical content scrolling rather than shrinking canvases below a usable minimum

#### Scenario: Align paired image areas

- **WHEN** pane headers wrap differently or qCBF crosshair, hover, or shared-window text changes
- **THEN** side-by-side panes SHALL retain equal canvas dimensions and aligned canvas tops and bottoms through shared header/image/footer rows

#### Scenario: Open the third pane for review

- **WHEN** the reviewer requests ΔCBF in the separate **Compare visits…** dialog
- **THEN** only the dialog SHALL own its third pane. The chart SHALL NOT acquire an overlay, another companion mode or inline rating controls.

## ADDED Requirements

### Requirement: Open review from a chart selection

**Compare visits…** SHALL appear beside **Pin current** and **Unpin** and require a selected, identifiable, acquired scan. A pin from another visit of the same subject SHALL prefill Reference and the selected scan Compared. Choices SHALL use the full inventory, not chart filters. Opening and using the dialog SHALL NOT modify chart state, the active data cache, the saved phase or chart preferences.

#### Scenario: Valid, unrelated, or absent pin

- **WHEN** `sub-014` Baseline run 01 is pinned and `sub-014` Week 12 run 02 is selected
- **THEN** the dialog SHALL open with those exact roles and runs; closing SHALL restore the chart selection and pin.
- **WHEN** the pin is missing, belongs to another subject or the same visit, or no longer resolves to an actual run
- **THEN** only the selected scan SHALL prefill, as Reference. With no identifiable selected scan the action SHALL be disabled; a subject without a second acquired visit SHALL have no completable pair.
