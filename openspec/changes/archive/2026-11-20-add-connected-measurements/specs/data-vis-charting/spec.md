## ADDED Requirements

### Requirement: Explicit Measurement Connections

The Visualize step SHALL offer an independent "Connect measurements by" control beside the axis and color controls, defaulting to None without silently inferring connection intent.

#### Scenario: Connection intent is explicit and independent

- **WHEN** the user chooses Subject in "Connect measurements by" while Color by is Site
- **THEN** eligible measurements SHALL connect by Subject while point colors SHALL remain assigned by Site
- **AND** choosing None SHALL restore the existing automatic plot without changing the axes or Color by
- **AND** changing connection intent alone SHALL NOT clear selection, unpin a reference, or change viewer preferences

The control SHALL list all non-excluded inspected columns, including continuous, ordinal, nominal, and identifier columns, plus "None" (default). Grouping SHALL use exact non-missing column values returned by the existing data-column read path, comparing the returned strings without numeric coercion, rounding, proximity matching, binning, or column-type changes. Changing either connection grouping or Color by SHALL NOT change the other. Choosing a grouping column SHALL express connection intent, not select a chart type. Column names, repeated rows, level ordering, or entering the step SHALL NOT silently activate connections.

### Requirement: Observed Measurement Trajectories

With a selected available non-excluded grouping column, ordinal or continuous X, continuous Y, and at least one eligible group, the chart SHALL connect observed markers in X order without generating values or changing per-measurement interaction.

#### Scenario: Observed measurements are followed in X order

- **WHEN** a group has observed measurements at the first and third ordered time points but no plotted measurement at the second
- **THEN** a straight segment SHALL connect the two observed markers in X order without inserting a marker or estimated value at the missing time point
- **AND** continuous X SHALL preserve numeric distances while ordinal X SHALL use equal spacing in resolved order
- **AND** clicking an original marker SHALL retain the existing per-measurement NIfTI selection behavior

For ordinal X, positions SHALL follow the X column's resolved level order at equal spacing, with original category labels and no swarm displacement. The resolved order SHALL use saved levels, otherwise inspection levels, followed by unlisted chart values in encounter order before domain filtering; only levels represented by visible measurements SHALL be plotted. For continuous X, positions and connections SHALL follow ascending numeric X with real numeric distances, regardless of row encounter order.

Connections SHALL join successive visible observed measurements within each group, including across missing visits or excluded/filtered measurements. The chart SHALL NOT invent measurements, estimated markers, averaged values, regression, smoothing, or statistical inference. Each plotted measurement SHALL retain its own marker, original X/Y values, scan identity, tooltip, viewer click behavior, and configured selected/pinned indicators. Lines SHALL remain visually subordinate to markers and SHALL NOT become viewer selection targets. Point color SHALL remain determined solely by Color by; connection grouping SHALL NOT recolor points or require one color per trajectory.

### Requirement: Ambiguous or Unavailable Connections

Connection eligibility SHALL use visible measurements after missing-axis exclusions and domain filters. Ambiguous groups SHALL retain their markers without lines; unavailable connections SHALL retain the automatic plot and saved intent with a concise explanation.

#### Scenario: Duplicate observations affect only their group

- **WHEN** one group has two measurements at the same X and another group has measurements at distinct X values
- **THEN** every measurement SHALL retain its marker, the ambiguous group SHALL have no lines with an explanation, and the other eligible group SHALL remain connected

A group SHALL require at least two measurements at distinct X values and no repeated X value. If any group has multiple visible measurements at the same X, all its markers SHALL remain visible but all its lines SHALL be omitted. An explanation SHALL state that multiple measurements at the same X prevent that group's connections. Other eligible groups SHALL remain connected. The chart SHALL NOT average duplicates, choose a GUI Run (ExploreASL Session), impose an arbitrary tie order, or silently subdivide a group.

#### Scenario: A chosen grouping cannot produce connections

- **WHEN** connection intent is saved but X is nominal, the grouping column is unavailable, or no group has sufficient unambiguous measurements
- **THEN** the existing automatic chart SHALL remain available with an explanation and the grouping preference SHALL NOT be discarded

Measurements missing only their grouping value SHALL remain plotted but unconnected; missing values SHALL NOT be combined into an Unknown trajectory. Groups with one measurement SHALL remain unconnected markers. Nominal X SHALL NOT be treated as temporal merely because it has a saved ordering. When X is nominal, the selected grouping column is absent or excluded, or no eligible group remains, the chart SHALL retain the existing automatic plot and show concise guidance explaining why connections are unavailable. The chosen grouping preference SHALL remain intact without silently changing types or selecting another column. Existing empty-axis, unsupported-Y, and no-plottable-data states SHALL take precedence.

### Requirement: Plain Connection Guidance

An actively connected plot SHALL include a short, truthful caption describing what each line follows. A suitable longitudinal plot with connections off SHALL offer an evidence-gated Subject suggestion that requires explicit activation.

#### Scenario: A contextual suggestion remains opt-in

- **WHEN** suitable longitudinal observations are plotted with no connection grouping selected
- **THEN** the suggestion SHALL leave the chart unchanged until "Connect by Subject" is activated
- **AND** activation SHALL select the actual inspected qCBF Subject column through the connection control's existing preference path and display the active caption

Subject connections across time points SHALL use wording such as "Each line follows one subject across time points"; other grouping/X choices SHALL use truthful grouping/order wording without claiming that nominal categories or arbitrary numeric columns represent time.

When connection intent is None, the inspected qCBF Subject identifier is available as a categorical column, X is the ordinal qCBF LongitudinalTimePoint column, Y is continuous, and visible observations include at least one eligible repeated Subject group, the interface SHALL offer a lightweight "Follow subjects across time points?" suggestion with a "Connect by Subject" action. Names alone SHALL NOT be sufficient evidence. The suggestion SHALL NOT appear for nominal X or an already selected grouping. Only an explicit action SHALL set the same persisted grouping preference used by the control, without altering axes, Color by, or other preferences.

## MODIFIED Requirements

### Requirement: Axis Assignment UI

The "Visualize" step SHALL render X-axis, Y-axis, and color-by dropdowns together with the independent "Connect measurements by" control. Column entries SHALL display a type badge. No chart-type picker SHALL be required.

#### Scenario: Dropdowns show type badges

- **WHEN** the axis assignment dropdowns render
- **THEN** each column entry SHALL display a colored badge indicating its type (continuous, ordinal, or nominal)

X SHALL list non-excluded columns, Y only non-excluded continuous columns, and color-by only non-excluded categorical (ordinal/nominal) columns plus "None" (default). The Y-axis dropdown SHALL be labeled "Y-axis (continuous)". Changing X or Y SHALL clear color-by but SHALL retain connection intent, subject to the connection availability rules.

#### Scenario: Color-by only shows categorical columns

- **WHEN** the color-by dropdown is opened
- **THEN** only ordinal and nominal columns SHALL be listed, plus a "None" option

#### Scenario: Color-by defaults to None

- **WHEN** the "Visualize" step is entered for the first time (no persisted assignment)
- **THEN** the color-by dropdown SHALL default to "None"

### Requirement: Chart Type Selection

Without an eligible explicit connection grouping, continuous Y + continuous X SHALL render a scatterplot and continuous Y + categorical (ordinal/nominal) X SHALL render a swarmplot. An eligible explicit connection grouping SHALL instead present connected markers for ordinal or continuous X as defined by Observed Measurement Trajectories. Y SHALL remain continuous; categorical Y SHALL disable rendering with the unsupported combination message.

#### Scenario: Scatterplot for continuous×continuous

- **WHEN** X-axis is assigned a continuous column, Y-axis is assigned a continuous column, and no eligible connection grouping is active
- **THEN** a scatterplot SHALL render using `ResponsiveScatterPlotCanvas`

#### Scenario: Swarmplot for continuous×categorical

- **WHEN** X-axis is assigned a categorical column, Y-axis is assigned a continuous column, and no eligible connection grouping is active
- **THEN** a swarmplot SHALL render using `ResponsiveSwarmPlotCanvas`

#### Scenario: Unsupported categorical Y

- **WHEN** Y-axis is assigned a categorical column
- **THEN** the chart area SHALL show "Unsupported combination. Use continuous×continuous (scatter) or continuous×categorical (swarm)." and no chart SHALL render

#### Scenario: Unsupported categorical×categorical

- **WHEN** both X and Y are assigned categorical columns
- **THEN** the chart area SHALL show the unsupported combination message and no chart SHALL render

### Requirement: Axis Assignment Restoration

On entering the "Visualize" step with a valid contract, the X-axis, Y-axis, and color-by dropdowns SHALL restore the last persisted values from `uiState.dataVis.axisAssignment`. Without a persisted axis assignment, X and Y SHALL be empty and color-by SHALL be None. The connection control SHALL independently restore according to Connection Grouping Persistence.

#### Scenario: Restore last assignment

- **WHEN** the user re-enters the Visualize step with a valid contract and `axisAssignment` has `{ x: "Total_GM_B", y: "GM_vol", colorBy: "Site" }`
- **THEN** the axis dropdowns SHALL be pre-set to those values and the chart SHALL render immediately, subject to separately restored connection intent

#### Scenario: Empty assignment for fresh contract

- **WHEN** the user enters the Visualize step for the first time (no persisted assignment)
- **THEN** X and Y SHALL be empty, color-by and connection grouping SHALL be None, and the chart area SHALL show the empty state

### Requirement: Canvas Chart Rendering

Scatterplots, connected-marker plots, and swarmplots SHALL use nivo's responsive canvas variants (`ResponsiveScatterPlotCanvas` and `ResponsiveSwarmPlotCanvas`) exclusively. SVG variants SHALL NOT be used. Connected-marker plots SHALL retain the existing point interaction and rendering preferences without adding a chart library.

#### Scenario: Scatterplot uses canvas renderer

- **WHEN** a scatterplot or connected-marker plot is rendered
- **THEN** the `ResponsiveScatterPlotCanvas` component SHALL be used, not `ScatterPlot`

#### Scenario: Swarmplot uses canvas renderer

- **WHEN** a swarmplot is rendered
- **THEN** the `ResponsiveSwarmPlotCanvas` component SHALL be used, not `SwarmPlot`

### Requirement: Chart Data Transformation

`chartData` SHALL contain typed nivo-ready points with preserved raw participant identifiers and correctly translated GUI Session and Run fields. A selected connection grouping value SHALL be retained independently of color-by without changing measurement count or scan identity; missing grouping values SHALL remain missing rather than becoming a shared Unknown group.

#### Scenario: Inspected rows become chart points

- **WHEN** visualization transforms rows using the saved column contract
- **THEN** point fields and numeric parsing SHALL satisfy this shape:

The `visualizationStore.chartData` SHALL store transformed nivo-ready data points, not raw TSV rows. Each point SHALL be an object with: `x` (X column value), `y` (Y column value, number), `id` (composite `participantId + "_" + run`), `colorBy` (categorical value or undefined), `participantId` (raw TSV `participant_id` value, e.g. `"sub-001Philips_01"`), `subject` (parsed from `participant_id`, e.g. `"sub-001Philips"`), `session` (parsed from `participant_id`, e.g. `"01"` — GUI Session), `run` (TSV `session` column value, e.g. `"ASL_1"` — GUI Run, used for qCBF filename and protocol URL). The transformation SHALL parse numeric values according to column types from the contract.

#### Scenario: Data point structure

- **WHEN** chart data is transformed from TSV rows with participant_id="sub-001Philips_01" and TSV session="ASL_1"
- **THEN** each point SHALL have `id` = `"sub-001Philips_01_ASL_1"` (participantId + "\_" + run), `subject` = `"sub-001Philips"`, `session` = `"01"`, `run` = `"ASL_1"`

#### Scenario: Tooltip fields map to correct values

- **WHEN** a tooltip displays for a point with participant_id="sub-001Philips_01" and TSV session="ASL_1"
- **THEN** the tooltip SHALL show Subject = `subject` field (`"sub-001Philips"`), Session = `session` field (`"01"`), Run = `run` field (`"ASL_1"`)

#### Scenario: Numeric values parsed for continuous columns

- **WHEN** a continuous column has value `"258.7638"` in the TSV
- **THEN** the transformed data point SHALL have the value as a number (`258.7638`), not a string

## REMOVED Requirements

None. The canonical audit found no wholly superseded requirement: the three-controls-only and axes-only assumptions are amended in place above; existing automatic plots, colors, ordering, indicators, tooltips, viewer identity, and filters remain required.
