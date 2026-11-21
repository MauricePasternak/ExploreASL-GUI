## ADDED Requirements

### Requirement: Connection Grouping Persistence

The visualization contract SHALL optionally persist the selected connection column as `uiState.dataVis.connectBy`, independently of `axisAssignment.colorBy`, through existing accepted project edits and autosave. An absent or null value SHALL mean None.

#### Scenario: Connection intent survives project reopening

- **WHEN** the user explicitly selects Subject for connections and saves and reopens the project
- **THEN** `connectBy` SHALL restore the selected column independently of Color by, while absent preferences in other projects SHALL continue to mean None
- **AND** changing connection intent SHALL NOT persist selected or pinned scan identities

Rendering an existing project SHALL NOT materialize a saved grouping or activate connections. Explicit selection SHALL use the existing accepted project edit and autosave lifecycle; selecting None SHALL remove or clear only the connection preference. A saved column SHALL restore on re-entry and reopening. A temporarily unavailable or ineligible column SHALL retain its saved name while chart guidance explains the unavailable connection state. Contract invalidation SHALL reset this preference with the other dependent chart setup.

## MODIFIED Requirements

### Requirement: Level Ordering

Level ordering SHALL edit persisted nominal and ordinal non-identifier levels to control categorical chart X-axis order and color-by palette assignments, without implying statistical relationships. Explicit connected-marker plots with ordinal X SHALL use the same resolved order at equal spacing; nominal reordering alone SHALL NOT enable connections.

#### Scenario: Categorical levels are displayed or reordered

- **WHEN** the user enters Level Ordering or changes a column type
- **THEN** available levels, persistence, and chart ordering SHALL follow these rules:

The Level Ordering step SHALL list non-identifier columns whose saved type is ordinal or nominal. Without a saved ordering, it SHALL display inspection levels in file encounter order for both types. Up/down controls SHALL persist edits in `levelOrderings`. Type changes SHALL NOT discover new levels. Charts SHALL use a column's saved ordering, or its inspection levels when no saved ordering exists, and SHALL append unlisted chart values in encounter order. The categorical X column SHALL determine swarmplot group order and explicit ordinal connected-marker positions; the color-by column SHALL independently determine palette assignments in both swarmplots and scatterplots, including connected-marker plots. Accepted ordering changes SHALL update mounted charts without rereading data columns. Reordering SHALL NOT imply statistical relationships or activate measurement connections.

#### Scenario: Ordinal defaults to file order

- **WHEN** an ordinal column has levels `["TimePoint_3", "TimePoint_1", "TimePoint_2"]`
- **THEN** without a saved ordering, the editor SHALL display `["TimePoint_3", "TimePoint_1", "TimePoint_2"]`

#### Scenario: Nominal defaults to file order

- **WHEN** a nominal column first encounters values in order `["Site_2", "Site_1", "Site_3"]`
- **THEN** the default ordering SHALL be `["Site_2", "Site_1", "Site_3"]`

#### Scenario: User reorders nominal levels

- **WHEN** the user reorders a nominal column's levels from `["Site_2", "Site_1", "Site_3"]` to `["Site_1", "Site_2", "Site_3"]`
- **THEN** the editor SHALL display and persist the new order, swarmplot X-axis groups SHALL follow that order when the column is assigned to X, and palette assignments SHALL follow that order when the column is assigned to color-by

#### Scenario: Identifiers do not create a Level Ordering step

- **WHEN** only identifier columns have ordinal or nominal types
- **THEN** the setup stepper SHALL skip Level Ordering, while identifiers SHALL remain available for categorical plotting

#### Scenario: Level ordering has no statistical effect

- **WHEN** the user reorders levels on a categorical X-axis
- **THEN** no trend line, ANOVA, or statistical inference SHALL be rendered as a consequence of the saved ordering
- **AND** lines joining observed measurements SHALL appear only with an explicitly selected eligible connection grouping, not as an inferred trend

### Requirement: Contract Persistence

Visualization setup SHALL persist its singular qCBF source, optional join configuration, typing, identifiers, level ordering, axes, optional connection grouping, filters, stage, and drawer state under `uiState.dataVis`.

#### Scenario: Visualization setup is saved to the project

- **WHEN** the data contract is persisted
- **THEN** its fields and nullable source shapes SHALL satisfy this schema:

The data contract SHALL persist to `uiState.dataVis` in the `.easl` project file. The persisted shape SHALL include: `qcbfSource` (`{ relativePath, fileHash }` or `null`, singular — replaces former `contractSources` array), `joinConfig` (`{ externalSource, keys, dropRightOn, naTokens, delimiter }` or `null` — where `externalSource` carries `{ absolutePath, fileHash, sheetName }`), `columnTypes` (record of column name to type), `identifiers` (object with `subject`, `session`, `run` column names), `levelOrderings` (record of column name to ordered levels array), `axisAssignment` (object with `x`, `y`, `colorBy`), optional `connectBy` (column name or null; absent means None), `domainFilters` (object with `xMin`, `xMax`, `yMin`, `yMax`), `stage` (one of `"selectData"`, `"columnTypes"`, `"levelOrdering"`, `"visualize"`), and `filtersExpanded` (boolean controlling the Visualization Settings drawer).

#### Scenario: Contract saved after file selection

- **WHEN** the user selects a TSV file and type inference completes
- **THEN** `qcbfSource` SHALL contain `{ relativePath, fileHash }` and `columnTypes` SHALL contain all inferred types

#### Scenario: Contract saved after level reorder

- **WHEN** the user reorders levels on a nominal column
- **THEN** `levelOrderings` SHALL be updated with the new order and persisted

#### Scenario: Axis assignment persisted

- **WHEN** the user assigns columns to X, Y, and colorBy axes
- **THEN** `axisAssignment` SHALL persist `{ x, y, colorBy }` to `uiState.dataVis` independently of optional `connectBy`

#### Scenario: Join config persisted

- **WHEN** the user configures a join and proceeds to Column Types
- **THEN** `joinConfig` SHALL persist with `externalSource` (containing `absolutePath`, `fileHash`, `sheetName`), `keys` (array of `{ left, right }` objects), `dropRightOn`, `naTokens`, and `delimiter`

## REMOVED Requirements

None. The canonical audit found no wholly superseded requirement. Level ordering and contract persistence are extended in place; existing identifier translation, cached column reading, source invalidation, and accepted project persistence remain authoritative.
