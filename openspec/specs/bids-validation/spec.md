# bids-validation Specification

## Purpose

Report BIDS dataset findings during both import workflows without confusing standards compliance with ExploreASL readiness or changing scientific import outcomes.

## Requirements

### Requirement: Local validation uses the current source dataset

The application SHALL validate locally using its pinned validator and bundled schema without an external executable, runtime download, or dataset upload. Native validation SHALL derive the dataset root from the expected active project rather than accept an arbitrary renderer-selected path.

#### Scenario: Each data source resolves its validation root

- **WHEN** validation is requested for the current BIDS-direct or DICOM project
- **THEN** native validation SHALL use the project root for BIDS-direct and its `rawdata/` for DICOM, reject mismatched identity or unavailable roots, and check the whole dataset with warnings and NIfTI checks enabled, standard ignore rules, no datatype/subject restriction, and no recursive derivative validation

### Requirement: Findings and operation failures remain distinct

The application SHALL return findings as a successful typed report and distinguish them from structured operation errors. Reports SHALL retain all findings and identify the validator revision, package version, bundled schema version, and targeted BIDS version. Dataset-relative locations SHALL be data, not filesystem authority.

#### Scenario: Dataset errors are returned successfully

- **WHEN** validation reports BIDS errors or warnings
- **THEN** the application SHALL preserve severity, code, code-level explanation, available contextual message, location, subcode, line and affected paths, show counts without silent truncation, and SHALL NOT describe the operation itself as failed

#### Scenario: Validation cannot run

- **WHEN** the validation operation fails
- **THEN** failed calls or report conversion SHALL show "Validation could not complete" with available human-facing guidance and SHALL NOT show "No issues reported"

### Requirement: BIDS-direct review validates automatically and independently

The first unconfirmed BIDS Review entry in an active project session SHALL automatically start validation alongside ASL scanning. Explicit metadata retry or re-scan SHALL request fresh validation. Validation SHALL remain available independently of the metadata scan's state.

#### Scenario: Initial ASL metadata scanning fails

- **WHEN** an unconfirmed BIDS project enters review and ASL metadata scanning fails or finds no groups
- **THEN** validation SHALL run independently and its report or operation error SHALL remain visible beside the existing scan recovery controls

#### Scenario: Confirmed BIDS review is revisited

- **WHEN** the user returns to a confirmed BIDS summary
- **THEN** the application SHALL retain any current-session report, offer manual validation when absent, and SHALL NOT automatically alter mappings or re-run the metadata scan

### Requirement: DICOM validation follows settled committed output

A terminal native DICOM result with committed output and no external-stop confirmation SHALL trigger validation of the whole committed `rawdata/`, not staging. The application SHALL deduplicate repeated observations of that result and SHALL make later qualifying imports or re-imports eligible again.

#### Scenario: Import partially succeeds

- **WHEN** native finalization settles a DICOM run with both committed and failed subjects and no outstanding external-stop confirmation
- **THEN** the application SHALL validate committed `rawdata/` once for that run while preserving the run's original committed/failed outcome

#### Scenario: The import summary observes a result after navigation

- **WHEN** the user revisits the summary and a qualifying native result is newly observed
- **THEN** that result SHALL be eligible even if completion occurred elsewhere, and worker stdout, process exit, or results with no committed output SHALL NOT independently trigger validation

### Requirement: Manual reruns share the automatic validation path

Both import arms SHALL offer "Run validation" before an attempt and "Run validation again" afterward, using the automatic path without resetting metadata edits or launching conversion. In-flight requests SHALL be deduplicated. Active scientific mutation or required external-stop confirmation SHALL disable new validation with an explanation.

#### Scenario: Files are corrected externally

- **WHEN** the user selects "Run validation again" after correcting dataset files
- **THEN** the application SHALL replace the previous attempt with a fresh report without changing metadata labels, assignments, or accepted import state

### Requirement: Validation is transient and project-scoped

Validation SHALL leave the desktop responsive and keep state transient, outside `project.easl`. Project close/replacement SHALL clear state and reject obsolete results. A new DICOM import SHALL invalidate previous reports and in-flight deliveries. The application SHALL NOT claim navigation or ignoring results cancels an in-process scan.

#### Scenario: The project changes during validation

- **WHEN** a previous project's validation finishes after that project is closed or replaced
- **THEN** its result SHALL NOT update the current project's report or state

### Requirement: Findings are advisory and readable

Both import arms SHALL share not-run, running, completed, and operation-error report states. Completed reports SHALL show counts and accessible findings with wrapped plain-text messages and paths, without mounting all rows of a large report. Findings and operation failures SHALL NOT alter existing import, confirmation, metadata, phase, or processing rules.

#### Scenario: BIDS errors coexist with a usable import

- **WHEN** a dataset has BIDS errors but otherwise satisfies the existing import confirmation or completion rules
- **THEN** the report SHALL show the findings while the existing confirmation and navigation actions SHALL remain governed only by their pre-existing requirements

#### Scenario: A report contains both errors and warnings

- **WHEN** validation returns mixed severities
- **THEN** errors SHALL appear before warnings, preserving validator order within each severity
- **AND** an "Errors only" filter SHALL restart pagination at the first page without changing totals or repair eligibility

#### Scenario: Validation reports no findings

- **WHEN** a completed report contains no errors or warnings
- **THEN** the report SHALL say "No issues reported", explain the Rust validator's beta and incomplete-parity status, and SHALL NOT certify BIDS compliance or ExploreASL readiness

### Requirement: Existing project backups have an explicit reviewed ignore repair

For an active BIDS-direct report containing `NOT_INCLUDED` at exactly `/project.easl.bak`, the application SHALL offer the existing reviewed setup repair flow. Validation SHALL remain read-only and SHALL NOT suppress findings. Cancel SHALL preserve files; successful confirmation SHALL rerun ordinary validation without changing acquisition mappings.

#### Scenario: A legacy BIDS project reports its GUI backup

- **WHEN** the user selects "Review ignore-file repair"
- **THEN** the application SHALL disclose the current root, every planned operation and text preview, warnings and conflicts, and require explicit confirmation before committing the current plan

#### Scenario: The user cancels or confirms repair

- **WHEN** the user cancels review or confirms a conflict-free current plan
- **THEN** cancellation SHALL preserve the source tree, while successful confirmation SHALL install only the reviewed changes and rerun validation; stale project/plan identity or scientific work SHALL prevent an inadmissible commit

#### Scenario: Other non-BIDS files remain reportable

- **WHEN** an unrelated filename or a lookalike under DICOM `rawdata/` is reported
- **THEN** the application SHALL retain that finding and SHALL NOT treat it as an owned project backup
