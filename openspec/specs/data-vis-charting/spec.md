# data-vis-charting Specification

## Purpose

Define chart configuration and rendering for population analysis data.

## Requirements

### Requirement: Axis Assignment UI

The "Visualize" step SHALL render X-axis, Y-axis, and color-by dropdowns together with the independent "Connect measurements by" control. Column entries SHALL display a type badge. No chart-type picker SHALL be required.

When non-excluded columns come from both sources, the dropdowns SHALL label column origins as "ExploreASL stats" or "External table". When only one source is available, the dropdowns SHALL omit source labels.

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

### Requirement: Empty Axis State

When no axes are assigned, the chart area SHALL show "Select X and Y columns to begin." When only one axis is assigned, the chart area SHALL show "Assign both X and Y to render the chart."

#### Scenario: No axes assigned

- **WHEN** both X and Y dropdowns are empty
- **THEN** the chart area SHALL show "Select X and Y columns to begin."

#### Scenario: Only X assigned

- **WHEN** X-axis has a column assigned but Y-axis is empty
- **THEN** the chart area SHALL show "Assign both X and Y to render the chart."

### Requirement: Axis Assignment Restoration

On entering the "Visualize" step with a valid contract, the X-axis, Y-axis, and color-by dropdowns SHALL restore the last persisted values from `uiState.dataVis.axisAssignment`. Without a persisted axis assignment, X and Y SHALL be empty and color-by SHALL be None. The connection control SHALL independently restore according to Connection Grouping Persistence.

#### Scenario: Restore last assignment

- **WHEN** the user re-enters the Visualize step with a valid contract and `axisAssignment` has `{ x: "Total_GM_B", y: "GM_vol", colorBy: "Site" }`
- **THEN** the axis dropdowns SHALL be pre-set to those values and the chart SHALL render immediately, subject to separately restored connection intent

#### Scenario: Empty assignment for fresh contract

- **WHEN** the user enters the Visualize step for the first time (no persisted assignment)
- **THEN** X and Y SHALL be empty, color-by and connection grouping SHALL be None, and the chart area SHALL show the empty state

### Requirement: Immediate Chart Re-render on Axis Change

Changing any axis dropdown (X, Y, or color-by) SHALL trigger `read_data_columns` for the newly needed columns and re-render the chart immediately. No "Render" button SHALL be required. The chart SHALL update as soon as the new data arrives.

#### Scenario: X-axis change triggers re-render

- **WHEN** the user changes the X-axis dropdown from "Total_GM_B" to "MeanMotion"
- **THEN** `read_data_columns` SHALL be called with the new column set and the chart SHALL re-render upon data arrival

#### Scenario: Color-by change triggers re-render

- **WHEN** the user changes color-by from "None" to "Site"
- **THEN** the chart SHALL re-render with points colored by the Site column values

### Requirement: Canvas Chart Rendering

Scatterplots, connected-marker plots, and swarmplots SHALL use nivo's responsive canvas variants (`ResponsiveScatterPlotCanvas` and `ResponsiveSwarmPlotCanvas`) exclusively. SVG variants SHALL NOT be used. Connected-marker plots SHALL retain the existing point interaction and rendering preferences without adding a chart library.

#### Scenario: Scatterplot uses canvas renderer

- **WHEN** a scatterplot or connected-marker plot is rendered
- **THEN** the `ResponsiveScatterPlotCanvas` component SHALL be used, not `ScatterPlot`

#### Scenario: Swarmplot uses canvas renderer

- **WHEN** a swarmplot is rendered
- **THEN** the `ResponsiveSwarmPlotCanvas` component SHALL be used, not `SwarmPlot`

### Requirement: Optional right Y-axis

The Axes tab in Visualization Settings SHALL offer a "Show right Y-axis" switch, off by default in both chart types. The preference SHALL persist per project as optional `uiState.dataVis.showRightAxis`. Enabling it SHALL display numeric Y-axis ticks on the right without duplicating the axis title, and reserve additional right margin for their labels. The left Y-axis SHALL remain unchanged.

#### Scenario: Right Y-axis defaults off

- **WHEN** a project has no saved right-axis preference
- **THEN** the switch SHALL be off and neither scatterplots nor swarmplots SHALL render a right Y-axis

#### Scenario: Right Y-axis is toggled

- **WHEN** the user enables or disables "Show right Y-axis"
- **THEN** the right axis and its additional margin SHALL update without reloading chart data
- **AND** the preference SHALL be retained after saving and reopening the project

### Requirement: Hover Tooltips

Hovering over a datapoint SHALL display a tooltip containing fields labeled Subject, Session, Run, X, and Y. If color-by is active, its value SHALL also be displayed under the label "Hue". Identifier values SHALL use the tooltip's inherited font, without a dedicated monospace style.

#### Scenario: Tooltip shows identifiers and values

- **WHEN** the user hovers over a datapoint with Subject="sub-001Philips", Session="01", Run="ASL_1", X=258.76, Y=0.64
- **THEN** the tooltip SHALL display all five values

#### Scenario: Tooltip includes color-by value

- **WHEN** color-by is set to "Site" and the user hovers over a point with Site="1"
- **THEN** the tooltip SHALL include "Hue: 1" in addition to the standard fields

### Requirement: Point Click Selection

Clicking a single unambiguous datapoint or choosing one from the point picker SHALL store its composite ID in transient `selectedPointId`. The NiiVue viewer SHALL resolve that ID in chart data and use the point's raw `participantId` and `run` (TSV `session`, GUI Run) for image loading. Chart rendering SHALL apply the selected-point indicator when enabled, without recoloring points or dimming other points. Image loading failure SHALL NOT clear the selected ID.

#### Scenario: Click stores selection and applies configured indicator

- **WHEN** the user clicks a datapoint with no other marker within hit range
- **THEN** `selectedPointId` SHALL become the clicked point's ID and the chart SHALL show its selected-point indicator if enabled

#### Scenario: Nearby or overlapping points open a picker

- **WHEN** the user clicks within hit range of more than one distinct scan marker on a scatterplot, connected-marker plot, or swarmplot
- **THEN** a picker near the click SHALL list the matching markers by distance from the click using their rendered positions, labeled with GUI Subject, Session, and Run
- **AND** choosing a marker by mouse or keyboard SHALL select that scan and close the picker
- **AND** dismissing the picker with Escape or a click outside it SHALL NOT change the selection unless the outside click selects another point

#### Scenario: Clicking empty chart space leaves selection unchanged

- **WHEN** the user clicks outside the hit range of every rendered marker
- **THEN** the chart SHALL NOT select a new point

#### Scenario: Click passes identifiers to viewer

- **WHEN** the user clicks a datapoint with participantId="sub-001Philips_01" and run="ASL_1"
- **THEN** the viewer SHALL resolve the selected point and use those values to construct the qCBF file request

#### Scenario: Selection persists on image failure

- **WHEN** the user clicks a datapoint and the qCBF image fails to load
- **THEN** `selectedPointId` SHALL remain the clicked point's ID

#### Scenario: Clicking new point replaces selection

- **WHEN** a point is selected and the user clicks a different point
- **THEN** `selectedPointId` SHALL be replaced with the new point's ID

### Requirement: Find a scan

Visualize SHALL expose a single searchable "Find a scan" control above the companion controls in the viewer panel, in all companion modes. Options SHALL represent distinct currently plotted scans and show GUI Subject, Session, and Run. Search SHALL match case-insensitive terms across those identifiers without changing chart filters or selection. The control SHALL be disabled when no scans are plotted.

#### Scenario: Search and select a plotted scan

- **WHEN** the user types part of a subject, session, or run and chooses a matching option by mouse or keyboard
- **THEN** the same chart selection SHALL be applied as if the user clicked that scan's marker, loading its primary qCBF and showing its selected-point indicator if enabled without changing any pinned reference or companion mode

#### Scenario: A chart selection is reflected in search

- **WHEN** a plotted scan is selected from the chart
- **THEN** the search control SHALL show that scan as its selected option

### Requirement: Selected Point Clearing on Axis Change

When any axis assignment changes (X, Y, or color-by), the selected point SHALL be cleared (`selectedPointId` set to `null`) and its chart indicator SHALL disappear. The primary pane SHALL return to idle. An existing pinned reference SHALL remain available independently of current chart rows; Pinned mode SHALL retain its reference image.

#### Scenario: X-axis change clears selection

- **WHEN** a point is selected and the user changes the X-axis dropdown
- **THEN** `selectedPointId` SHALL be cleared and primary SHALL return to idle without discarding a pin

#### Scenario: Color-by change clears selection

- **WHEN** a point is selected and the user changes color-by
- **THEN** `selectedPointId` SHALL be cleared while an existing pinned reference remains available

### Requirement: Configurable datapoint indicators

Visualization Settings SHALL independently control selected-point and pinned-point indicators in both chart types, defaulting both on. Indicators SHALL use theme-contrasting outlines without changing point fill colors, opacity, or category assignments. Indicator preferences SHALL persist per project while selection and pin identities remain transient.

#### Scenario: Default indicators distinguish selection and pin

- **WHEN** a project has no saved indicator preferences and a visible point is both selected and pinned
- **THEN** the Chart tab's "Show selected datapoint" and "Show pinned datapoint" switches SHALL both be on, including for existing projects
- **AND** scatterplots and swarmplots SHALL show selection as a circular ring and the pin as a square outline, with the ring fitting inside the square when both apply
- **AND** a compact chart key SHALL identify enabled indicators

#### Scenario: Indicators can be hidden independently

- **WHEN** the user turns either indicator switch off
- **THEN** only that indicator and its key entry SHALL disappear, without clearing selection, unpinning the reference, changing viewer images, or hiding the datapoint
- **AND** the chart key SHALL be hidden when both indicators are off

#### Scenario: Indicator preferences survive reopening

- **WHEN** the user saves and reopens a project with either indicator preference off
- **THEN** the corresponding switch and chart rendering SHALL retain that preference through optional `showSelectedPointIndicator` and `showPinnedPointIndicator` booleans under `uiState.dataVis`, saved by existing project autosave
- **AND** missing preferences SHALL remain absent until explicitly edited

### Requirement: Color-By Grouping

Charts SHALL order categorical values using the saved level ordering or inspection defaults and color them with the specified accessible palette, without adding color-by legends or swarmplot subgroups.

#### Scenario: Filtered chart rows are grouped and colored

- **WHEN** color-by is categorical or None
- **THEN** palette assignment and swarmplot grouping SHALL follow these rules:

For each categorical chart column, charts SHALL use its saved `levelOrderings` entry when present, otherwise its inspection levels in file encounter order. Unlisted chart values SHALL be appended in encounter order before domain filtering; duplicate levels SHALL appear only once. If neither saved nor inspection levels exist, chart values SHALL determine encounter order.

When color-by is set to a categorical column, points SHALL be colored by the column's values using the Okabe-Ito 8-color colorblind-safe palette, assigned by position in that column's resolved order and cycled for additional values. Palette assignments SHALL use the complete resolved order, including configured levels absent from plotted rows, and append unlisted values from chart rows before domain filtering, so domain filtering SHALL NOT reassign colors. Scatterplots SHALL include only color-by series present in filtered rows, in resolved order, with their assigned colors. If color-by is "None", all points SHALL use a single default color. Swarmplots SHALL group points by X-axis category and color individual nodes within each group, without separate color-by subgroups. X-axis groups SHALL follow the X column's resolved order, including only categories present in filtered chart rows. Neither chart SHALL configure a color-by legend.

#### Scenario: Single color when no color-by

- **WHEN** color-by is "None"
- **THEN** all points SHALL be rendered with a single default color

#### Scenario: Okabe-Ito palette for color-by

- **WHEN** color-by is set to a categorical column whose resolved order contains 3 values
- **THEN** those values SHALL be assigned the first 3 colors of the Okabe-Ito palette in resolved order

#### Scenario: Grouped swarm with color-by

- **WHEN** a swarmplot is rendered with color-by set to "Site" and X-axis is "Subject"
- **THEN** within each subject group, points SHALL be colored by their Site value without creating separate Site swarms

#### Scenario: Saved level order controls chart groups

- **WHEN** X is assigned to Site, saved `levelOrderings` specifies `["Site_1", "Site_2"]`, and filtered chart rows first encounter `Site_2`, then `Site_1`
- **THEN** swarmplot X-axis groups SHALL be `["Site_1", "Site_2"]`

#### Scenario: Filtering preserves category colors and removes empty groups

- **WHEN** the color-by order is `["Site_1", "Site_2"]` and domain filters remove all rows with `Site_1`
- **THEN** `Site_2` SHALL retain the second palette color in both chart types, and swarmplots with X assigned to Site SHALL show only the `Site_2` group

### Requirement: Missing Data Exclusion in Charts

Charts SHALL exclude rows missing axis values, distinguish missing-data exclusions from domain filtering, and retain rows missing only non-axis data.

#### Scenario: Chart rows contain missing values or become unplottable

- **WHEN** supported axes and domain filters are applied
- **THEN** exclusions, counters, empty-state text, and Unknown coloring SHALL follow these rules:

Rows where either the X or Y column value is missing SHALL be excluded from chart data. With supported axes assigned and at least one plottable point remaining after domain filtering, the chart SHALL display "N points plotted" with an additional "(M rows excluded due to missing data)" count when exclusions exist, and a separate count when domain filters hide points. When supported assigned axes yield no valid points before domain filtering, the chart SHALL show "No plottable data. Selected columns have no valid values." When domain filters hide all otherwise valid points, the chart SHALL instead direct the user to adjust or clear the range filters in Visualization Settings. Neither empty state SHALL show a point, exclusion, or domain-filter counter. Rows with missing color-by values SHALL be grouped under "Unknown" and receive the palette color at its position in the resolved order like other categorical values, not a reserved gray color. Rows with missing non-axis values SHALL NOT be excluded.

#### Scenario: Rows excluded for missing axis values

- **WHEN** supported axes are assigned, a 1000-row dataset has 50 rows with missing Y values and 950 otherwise plottable rows, and no domain filters hide points
- **THEN** 950 points SHALL be plotted and the counter SHALL read "950 points plotted (50 rows excluded due to missing data)"

#### Scenario: Missing color-by shows as Unknown

- **WHEN** color-by is set to "Site" and 10 rows have missing Site values
- **THEN** those 10 points SHALL have color-by value "Unknown", receive its resolved-order palette color, and show "Hue: Unknown" in their tooltips; no color-by legend SHALL be configured

#### Scenario: All rows excluded

- **WHEN** supported axes are assigned and all rows have missing values in either X or Y column
- **THEN** the chart area SHALL show "No plottable data. Selected columns have no valid values." without a point or exclusion counter

### Requirement: Domain Filter Inputs

Visualization settings SHALL expose persisted axis-range filters in a right-side drawer, treating empty bounds as unrestricted and deriving placeholders from chart data.

#### Scenario: A user opens settings and changes axis bounds

- **WHEN** visualization range filters are displayed or edited
- **THEN** drawer state, inputs, placeholders, and filtering SHALL follow these rules:

A "Settings" button beside the axis controls SHALL toggle a right-side drawer titled "Visualization Settings". Its "Axes Range Filters" section SHALL contain four inputs: X min, X max, Y min, Y max. Placeholders SHALL show numeric chart-data min/max values, or an em dash when unavailable. Empty inputs SHALL mean no filter for that bound. Entered values SHALL filter chart rows; an X bound SHALL retain only numeric X values satisfying that bound. Drawer open state SHALL persist in `uiState.dataVis.filtersExpanded`, alongside separate persisted domain filter values.

#### Scenario: Settings drawer closed by default

- **WHEN** the Visualize step is entered for the first time
- **THEN** the Visualization Settings drawer SHALL be closed

#### Scenario: Placeholder values show data range

- **WHEN** the Settings drawer is open and numeric X-axis chart data ranges from 0.63 to 0.68
- **THEN** the X min input placeholder SHALL show "0.63" and the X max input placeholder SHALL show "0.68"

#### Scenario: Filter narrows visible data

- **WHEN** the user enters X min = 0.65 on a scatterplot
- **THEN** only points with X ≥ 0.65 SHALL be rendered

#### Scenario: Decimal range input survives asynchronous settings updates

- **WHEN** the user types `0.25` into a range input and tabs away while earlier edits are being accepted
- **THEN** the input SHALL retain intermediate text such as `0.` during typing and the completed bound SHALL be `0.25`
- **AND** only explicitly clearing the input SHALL unset that bound

#### Scenario: Range filters hide the selected scan

- **WHEN** an accepted range filter hides the last plotted point for the selected scan
- **THEN** `selectedPointId` and the cached primary image SHALL be cleared, the primary pane SHALL return to idle, measurements SHALL disappear, and Pin current and Compare visits SHALL be disabled
- **AND** relaxing the filter SHALL NOT restore the selection
- **AND** range filters SHALL preserve the independent pin, companion mode, and pinned reference image

#### Scenario: Range filters leave the selected scan visible

- **WHEN** at least one point for the selected scan remains visible after filtering
- **THEN** the scan SHALL stay selected with its cached image and display measurements from a visible point

#### Scenario: Empty inputs show all data

- **WHEN** all four filter inputs are empty
- **THEN** all non-missing data points SHALL be rendered

#### Scenario: Settings drawer state persists

- **WHEN** the user opens the Settings drawer, navigates away, and returns
- **THEN** the drawer SHALL be open (state restored from `uiState.dataVis.filtersExpanded`)

### Requirement: Nivo Theme Integration

Chart colors SHALL adapt to the active Mantine color scheme (light/dark). A shared `buildNivoTheme(colorScheme)` utility SHALL return a nivo theme object mapping: `axis.text.fill`, `axis.ticks.line.stroke`, `grid.line.stroke` (low opacity), `axis.domain.line.stroke`, and `legends.text.fill`. Point colors SHALL come from the Okabe-Ito palette, not the theme. The chart background SHALL be transparent (inherit from Mantine card/paper).

#### Scenario: Dark mode theme

- **WHEN** the Mantine color scheme is "dark"
- **THEN** axis text SHALL use a light color, grid lines SHALL use a low-opacity light color, and the theme's legend text color SHALL be light without configuring a color-by legend

#### Scenario: Light mode theme

- **WHEN** the Mantine color scheme is "light"
- **THEN** axis text SHALL use a dark color, grid lines SHALL use a low-opacity dark color, and the theme's legend text color SHALL be dark without configuring a color-by legend

#### Scenario: Point colors unaffected by theme

- **WHEN** color-by is active and the theme switches from light to dark
- **THEN** point colors SHALL remain the same (Okabe-Ito palette is theme-independent)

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
