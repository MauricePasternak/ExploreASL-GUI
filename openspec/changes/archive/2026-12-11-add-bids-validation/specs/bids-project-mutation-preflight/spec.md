## MODIFIED Requirements

### Requirement: BIDS ignore output is deterministic

Ignore-file planning SHALL preserve existing bytes and append only missing required entries in canonical order, respecting existing line endings and retaining byte-identical no-ops.

#### Scenario: Setup plans required ignore entries

- **WHEN** `.bidsignore` is absent, complete, or missing required entries
- **THEN** planned bytes and no-op classification SHALL follow these rules:

For BIDS-direct and repair, the required ignore entries SHALL be `project.easl`, `project.easl.bak`, `.easl_staging`, and `rawdata/`, in that canonical append order. Reviewed DICOM setup SHALL require the first three. Entry matching SHALL compare trimmed logical lines. If `.bidsignore` is absent for BIDS-direct or repair, the planned bytes SHALL be exactly `project.easl\nproject.easl.bak\n.easl_staging\nrawdata/\n`. If all required entries exist, the file SHALL be a byte-preserving `no-op` even when spacing, ordering, duplicates, final-newline state, or CRLF differs.

When entries are missing, existing bytes SHALL be preserved exactly. The append newline SHALL be `\r\n` if any CRLF occurs in existing content, otherwise `\n`. If nonempty existing content lacks a complete final line ending, one append newline SHALL first terminate it; each missing entry SHALL then be appended once in canonical order and terminated by that newline. A trailing `\r` SHALL be completed with `\n` rather than receiving an extra separator.

#### Scenario: Missing file has canonical bytes

- **WHEN** `.bidsignore` does not exist for BIDS-direct setup or repair
- **THEN** preflight SHALL plan creation with exact bytes `project.easl\nproject.easl.bak\n.easl_staging\nrawdata/\n`

#### Scenario: Missing file for reviewed DICOM setup

- **WHEN** `.bidsignore` does not exist for reviewed DICOM setup
- **THEN** preflight SHALL plan creation with exact bytes `project.easl\nproject.easl.bak\n.easl_staging\n`

#### Scenario: LF file lacks final newline

- **WHEN** BIDS-direct setup or repair finds `.bidsignore` containing exact bytes `derivatives/` and lacking all required entries
- **THEN** planned bytes SHALL be `derivatives/\nproject.easl\nproject.easl.bak\n.easl_staging\nrawdata/\n`

#### Scenario: CRLF style is preserved

- **WHEN** BIDS-direct setup or repair finds `.bidsignore` containing exact bytes `derivatives/\r\nproject.easl\r\n`
- **THEN** planned bytes SHALL be `derivatives/\r\nproject.easl\r\nproject.easl.bak\r\n.easl_staging\r\nrawdata/\r\n`

#### Scenario: Existing required lines cause byte-preserving no-op

- **WHEN** every required entry exists as a trimmed logical line
- **THEN** the planned and committed bytes SHALL equal the original bytes exactly
