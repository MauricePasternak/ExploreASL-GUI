## MODIFIED Requirements

### Requirement: Current schema persisted and runtime boundaries

The only supported project schema SHALL declare integer `schemaVersion: 2`, independently of application SemVer. Saved configuration SHALL retain the current top-level `projectMeta`, `mappingState`, `dataPar`, and `uiState` sections, SHALL omit legacy `version` and runtime `rootPath`, and SHALL contain no transient run ownership, loaded scientific data, or form drafts. The runtime root SHALL derive exclusively from the parent of the opened `project.easl`. Closed project-owned objects SHALL reject unknown fields. Declared loose scientific metadata and DataPar extension fields SHALL preserve unknown JSON values. Missing optional settings in existing projects SHALL remain unset during inspection, opening, ordinary save and unrelated edits; equivalent absent nullable selections SHALL serialize consistently as `null`. New-project creation alone SHALL initialize the 25 scalar switch choices from the native-owned policy described in Authoritative scalar switches, leaving selectors, numeric/text fields, arrays and hidden SkipIfNo fields optional. General DataPar defaults and parsing SHALL remain sparse; no schema bump or migration SHALL be introduced. Explicit confirmation of missing choices SHALL use the existing Parameters edit and shared persistence lifecycle.

#### Scenario: Current project is saved

- **WHEN** a supported configuration is saved
- **THEN** the output SHALL be readable JSON with `schemaVersion: 2`, no application-version envelope, and no authoritative absolute project root

#### Scenario: Scientific extension fields survive

- **WHEN** valid current configuration contains unknown BIDS metadata or DataPar extension values
- **THEN** save and reopen SHALL preserve those values without treating them as project-schema extensions
