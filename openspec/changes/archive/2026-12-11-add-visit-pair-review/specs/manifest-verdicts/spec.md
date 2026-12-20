## ADDED Requirements

### Requirement: One persistent judgment per reviewer and unordered run pair

Pair judgments SHALL belong to `uiState.manifest` in the current `project.easl`, independently of visit/run verdicts and resolutions. Their identity SHALL be a registered reviewer ID and an unordered pair of exact runs of one subject in different visits. Both display orientations SHALL address the same record; the reason SHALL retain its authored reference and compared direction.

#### Scenario: A directional note survives a swap

- **WHEN** a reviewer saves “Delay was shorter at Week 12” for Baseline run 01 → Week 12 run 02, then opens Week 12 run 02 → Baseline run 01
- **THEN** the same judgment SHALL be visible with the note labeled Baseline run 01 → Week 12 run 02. Swapping alone SHALL cause no project write. Changing only status or reaffirming stale evidence SHALL keep the note's authored direction; explicitly saving rewritten text SHALL bind it to the direction in which it was edited, without creating another record. Swapping between typing and saving SHALL NOT relabel the text.
- **AND** the other Week 12 run or another reviewer SHALL have an independent judgment.

#### Scenario: Save and reopen a project

- **WHEN** a pair save is accepted and shared project persistence completes
- **THEN** reopening the project SHALL restore the exact pair, reviewer, decision, reason, note direction and captured processing evidence. Drafts, maps, masks, chart state and derived voxels SHALL NOT be persisted as pair records. Projects without pair records SHALL open and save without migration or an empty pair field.
- **AND** native rejection SHALL leave the previous accepted record intact; a disk save failure SHALL use the existing unsaved/error/retry state rather than claim durable success.

#### Scenario: Delete a saved decision

- **WHEN** a reviewer confirms deletion of a saved pair decision in **Compare visits**
- **THEN** only that reviewer's decision for that unordered pair SHALL be removed through shared project autosave. Deletion SHALL respect Manifest write guards and SHALL remain available if a saved endpoint is no longer in the inventory. Other pair decisions and ordinary verdicts SHALL remain unchanged.

#### Scenario: Reject invalid records without erasing historical reviews

- **WHEN** a new edit combines runs from different subjects or the same visit, names a placeholder run or unregistered reviewer, supplies an invalid reason, or targets a project that is no longer current
- **THEN** it SHALL NOT create or replace any judgment. A malformed persisted decision or two records for the same reviewer and unordered pair SHALL fail current-project validation; disappearance of source files alone SHALL NOT invalidate the project.
- **AND** native acceptance SHALL require two actual targets, an explicit registered reviewer, a supported choice, and a nonempty trimmed reason of at most 500 Unicode characters.

### Requirement: Staleness follows both selected runs

Pair review SHALL compare saved and current processing evidence for **each endpoint**: its visit's Structural completion and its exact ASL run's completion. A known change on either side SHALL mark the reviewer's decision **Stale**, preserving choice, author and reason. If no change is known and evidence is unavailable, the UI SHALL indicate that freshness cannot be verified.

#### Scenario: Reprocess or reaffirm

- **WHEN** Week 12 run 01 is reprocessed after a Baseline run 01 / Week 12 run 02 review
- **THEN** the pair SHALL remain unchanged on that basis. A subsequent completed reprocessing of Week 12 run 02, Baseline run 01, or Structural for either visit SHALL make the pair stale when evidenced. A change on one side SHALL be detected even when the other side has a later timestamp.
- **AND** an unrelated subject's reprocessing, changed display order or a Population-wide completion timestamp alone SHALL NOT make it stale.
- **AND** opening, swapping or refreshing SHALL NOT clear staleness. The same reviewer SHALL be able to explicitly reaffirm the unchanged choice and note against current evidence; this SHALL update only that reviewer's pair and SHALL NOT block export.
