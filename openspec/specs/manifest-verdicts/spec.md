# manifest-verdicts Specification

## Purpose

Define manifest verdict persistence and state management.

## Requirements

### Requirement: Population Re-run Locks Manifest Phase

Committed Population execution SHALL invalidate its completion prerequisite while separate active-processing guards block Manifest navigation; rejected pre-commit attempts SHALL preserve prerequisites and all reviewer verdicts.

#### Scenario: Population is restarted or preparation fails before commit

- **WHEN** native processing snapshots update Population execution state
- **THEN** eligibility, navigation guards, prerequisite preservation, and verdict staleness SHALL follow these rules:

An accepted native Population execution-commit snapshot SHALL clear Population completion under the existing `processing-store` contract. Native `allowedPhases`, consumed by `canAccessPhase`, SHALL retain the project's current phase (including a restored saved phase) and earlier phases while requiring Population completion for later Manifest access. Independently, active processing (`preparing`, `running`, `finalizing`, or `cancelling`) SHALL disable Manifest navigation and redirect direct Manifest routes under the `manifest-phase` contract; no separate manifest lockout state SHALL be added. A rejected start or pre-commit preparation failure SHALL preserve prior prerequisite access once processing is inactive. No reviewer verdict SHALL be deleted; all verdict slices persist and become stale only according to prior-module mtimes.

#### Scenario: Re-running Population disables Manifest nav

- **WHEN** a user with stored multi-reviewer verdicts re-runs Population and an accepted native snapshot reports execution commit
- **THEN** `processing.population.completed` SHALL become `false` and active processing SHALL disable the Manifest nav button even if the saved current phase keeps Manifest in native `allowedPhases`

#### Scenario: Verdicts remain on disk during re-run

- **WHEN** a Population re-run is in flight with verdicts from multiple reviewers
- **THEN** all persisted reviewer verdict slices SHALL remain unchanged

### Requirement: Current manifest configuration

Current manifest configuration SHALL use a validated ordered reviewer registry with indexed verdicts and resolutions, rejecting legacy identities and provenance placement while preserving individual verdict semantics.

#### Scenario: Manifest configuration is accepted or loaded

- **WHEN** current project state contains reviewer and verdict data
- **THEN** registry constraints, map defaults, legacy rejection, and provenance placement SHALL satisfy this schema:

Current configuration SHALL contain `uiState.manifest` with an ordered registry of one to five reviewers, a registered `activeReviewerId`, reviewer-indexed `verdicts`, and SubjectSession-indexed `resolvedVerdicts`. Verdict and resolution maps SHALL default to empty maps; empty reviewer slices SHALL be valid. Every reviewer SHALL have a unique UUID, a nonempty label of at most 100 Unicode characters, and a UTC creation timestamp. Verdict keys SHALL belong to registered reviewers. Flat verdict maps, missing implicit-reviewer identities, and legacy manifest `lastRunVersions`/`lastPopulationRunMtime` fields SHALL not be accepted. Current Population provenance SHALL remain under `uiState.processing.population.lastRun`. Individual verdict status, reason, notes, and staleness timestamp semantics SHALL remain unchanged.

#### Scenario: New current project has review state

- **WHEN** a project is created
- **THEN** it SHALL contain one explicit active reviewer and empty verdict/resolution maps

#### Scenario: Single-reviewer indexed verdicts round-trip

- **WHEN** current configuration has one reviewer and verdicts under that ID
- **THEN** save/reopen SHALL preserve the same registry and indexed representation

#### Scenario: Multi-reviewer verdicts round-trip

- **WHEN** current configuration has multiple reviewers and independent verdict slices
- **THEN** save/reopen SHALL preserve every registered slice

#### Scenario: Invalid reviewer keys or flat maps are rejected

- **WHEN** current configuration contains unregistered reviewer keys or flat SubjectSession verdicts
- **THEN** validation SHALL reject it without conversion or substituted defaults

#### Scenario: Resolved verdicts parse alongside reviewer verdicts

- **WHEN** reviewer verdicts and SubjectSession resolutions are valid
- **THEN** both maps SHALL survive save/reopen

#### Scenario: Fail verdict without reason is rejected at parse time

- **WHEN** an indexed Fail verdict lacks a reason
- **THEN** validation SHALL identify the offending entry and opening SHALL fail safely

### Requirement: Independent visit and ASL run verdicts

Each reviewer SHALL have at most one accepted verdict for the visit and one per canonical ASL run in it. The same registered-reviewer, validation, native timestamp, autosave and no-op rules SHALL apply at both levels. Neutral SHALL mean absence. Optional run ratings and resolutions SHALL be independent of the existing visit maps.

#### Scenario: Reopen an existing visit-only project

- **WHEN** the current-format project contains an adjudicated visit and two inventoried ASL runs, but no run ratings
- **THEN** the original visit ratings and adjudication SHALL survive, both runs SHALL start Neutral, and writing a valid Fail on one run SHALL NOT fill or change the visit or other run.

#### Scenario: Independent edits round-trip

- **WHEN** a registered reviewer records a visit Pass with notes, a run 1 Pass and a run 2 Fail with a reason, then edits or clears just run 2
- **THEN** only run 2's accepted verdict and its affected resolution SHALL change; valid values SHALL survive save/reopen. Both levels SHALL capture the parent visit's Structural/ASL evidence reference, not the time of the edit.

#### Scenario: Invalid verdict leaves accepted data unchanged

- **WHEN** a reviewer submits Fail without one of `motion`, `coverage`, `dropout`, `artifact`, `registration`, `other`, or notes exceed 500 Unicode characters
- **THEN** validation SHALL reject the edit visibly without replacing an accepted verdict. Pass SHALL allow an optional reason and notes.

#### Scenario: Run-only reviewer removal

- **WHEN** a reviewer's only accepted decisions are run ratings
- **THEN** removing that reviewer SHALL require the existing nonempty-review confirmation; cancelling SHALL preserve all ratings. A confirmed removal SHALL delete only that reviewer's ratings, and dropping to one reviewer SHALL clear resolutions at both levels. Renaming SHALL preserve the reviewer's ID and ratings.

### Requirement: Registered reviewer targeting

Verdict edits SHALL allow an explicit registered reviewer ID or default to the registered active ID. This selection rule SHALL apply for every reviewer count. Invalid reviewer IDs SHALL not create verdict slices. SubjectSession indexing and prior-module timestamp capture SHALL retain their existing meanings.

#### Scenario: Explicit reviewerId writes to correct slice

- **WHEN** an explicit registered reviewer differs from the active reviewer
- **THEN** only the explicit reviewer's verdict slice SHALL change

#### Scenario: Omitted reviewerId defaults to activeReviewerId

- **WHEN** a verdict edit omits reviewer identity
- **THEN** it SHALL target the active registered reviewer

#### Scenario: Single-reviewer mode writes an indexed verdict

- **WHEN** a sole reviewer edits a verdict
- **THEN** the verdict SHALL remain under that reviewer's ID

### Requirement: Indexed reviewer staleness reference

Verdict staleness SHALL compare captured Structural/ASL completion time with the available current maximum per reviewer, excluding unavailable timestamps and Population-only mtime changes.

#### Scenario: Existing reviewer verdicts are checked for staleness

- **WHEN** QC controls project the active indexed reviewer slice
- **THEN** capture time, stale classification, and empty-result handling SHALL follow these rules:

A captured verdict's `setAt` SHALL equal the integer maximum Structural/ASL completion mtime, or zero when unavailable. A nonzero `setAt` SHALL be stale when an available current maximum differs; zero or unavailable current mtimes SHALL not be marked stale. Staleness SHALL use a reviewer-indexed result for every reviewer count, including empty reviewer results. QC controls SHALL read only the active slice. Population-only reruns SHALL not make verdicts stale solely because Population's mtime changes.

#### Scenario: Verdict flagged stale after prior module re-run

- **WHEN** a prior-module completion mtime changes after review
- **THEN** the affected SubjectSession SHALL appear in its reviewer's stale result

#### Scenario: One reviewer stale, another fresh

- **WHEN** two reviewers captured different prior-module mtimes
- **THEN** only the reviewer with the outdated value SHALL see staleness

#### Scenario: Verdict remains fresh after Population-only re-run

- **WHEN** Population completes again without changed prior-module mtimes
- **THEN** no reviewer verdict SHALL become stale solely for that rerun

### Requirement: Autosaved review configuration

Valid review edits SHALL update accepted configuration and schedule shared autosave. Reviewer registry, active ID, indexed verdicts, and resolutions SHALL persist independently of page mount or explicit navigation. Pending edits SHALL flush on Save/close. Failed saving SHALL preserve unsaved review state and expose retry guidance.

#### Scenario: Verdict survives save and reload

- **WHEN** one or multiple reviewers edit verdicts and persistence completes
- **THEN** reopening SHALL preserve all indexed values and timestamps

#### Scenario: Resolved verdicts survive save and reload

- **WHEN** resolution persistence completes
- **THEN** reopening SHALL retain the same SubjectSession resolution

#### Scenario: Reviewer registry survives save and reload

- **WHEN** registry persistence completes
- **THEN** IDs, labels, creation timestamps, and active selection SHALL remain unchanged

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
