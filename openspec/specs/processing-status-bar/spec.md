# processing-status-bar Specification

## Purpose

Define the global status indicator for active and completed processing.

## Requirements

### Requirement: Global Processing Status Indicator

The project footer SHALL show noninteractive per-module distinct subject/session completion counts for every non-idle phase, requiring all expected runs for ASL completion, without lifecycle labels or accents.

#### Scenario: Global processing progress is projected into the footer

- **WHEN** processing phase or subject-module statuses change
- **THEN** visibility, ordering, missing identifiers, counting, and interaction SHALL follow these rules:

The Layout component SHALL render `ProcessingStatusBar` in the project footer. The indicator SHALL be hidden only when `processingPhase` is `idle`. For other phases it SHALL show progress counts for modules present in `subjectStatuses`, ordered Structural, ASL, Population. Each count SHALL use distinct subject/session identifiers within that module; missing identifiers, including subjectless Population rows, SHALL share one empty identifier. For non-ASL modules, an identifier SHALL count as complete when any corresponding row has status `complete`. The display SHALL use text such as "Structural 3/5 · ASL 2/5" without a phase label or phase-specific accent. The indicator SHALL be noninteractive and SHALL NOT navigate on click.

ASL completion SHALL require a complete status for every expected run. For each subject/session, use the attached active run's ASL targets when present, otherwise the discovered `aslRuns`, together with recorded ASL runs. Compare normalized run identifiers (`01` and `1` are the same run). A missing, pending, incomplete or outdated run, including a completed row with `bids2legacyExists: false`, SHALL prevent the subject/session from counting as complete. Population eligibility SHALL NOT determine this count.

#### Scenario: Active processing indicator

- **WHEN** processing is running with Structural status rows for five subject/sessions, three of them complete
- **THEN** the Layout status bar SHALL show "Structural 3/5" without a "Running" label

#### Scenario: Indicator is noninteractive

- **WHEN** the user clicks the processing status indicator while on a different route
- **THEN** the route SHALL remain unchanged

#### Scenario: No status rows outside idle

- **WHEN** the processing phase is not `idle` and `subjectStatuses` is empty
- **THEN** the indicator group SHALL render without progress text or a fallback phase label

#### Scenario: Partial ASL run completion

- **WHEN** one subject/session has an ASL row marked `complete` and another ASL run marked `incomplete`
- **THEN** that subject/session SHALL contribute one to the ASL total and zero to the completed count

#### Scenario: Missing expected ASL status

- **WHEN** a subject/session expects runs `01` and `02` and only run `1` has a status, marked `complete`
- **THEN** the footer SHALL show `ASL 0/1` for that session
- **AND** after run `2` also completes it SHALL show `ASL 1/1`

### Requirement: Processing Phase Subscription

The status indicator SHALL subscribe to `processingPhase`, `subjectStatuses`, `availableSubjects` and attached active targets from the processing store. Phase changes SHALL determine visibility, and status or expected-run changes SHALL update module counts without requiring a phase transition.

#### Scenario: Status changes update counts

- **WHEN** a Structural status changes from `incomplete` to `complete` while `processingPhase` remains `running`
- **THEN** the Structural completion count SHALL update

#### Scenario: Idle hides indicator

- **WHEN** `processingPhase` transitions to `idle`
- **THEN** the status indicator SHALL no longer render, even if status rows remain
