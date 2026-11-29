# manifest-csv-export Specification

## Purpose

Define the Manifest ratings spreadsheet: one table of visit and ASL run ratings, source files, and final decisions, saved as CSV or TSV.

## Requirements

### Requirement: CSV Export Save Dialog

**Export ratings…** SHALL directly open the native Tauri save dialog with default filename `manifest_export.csv` and a filter allowing `.csv` and `.tsv`. The existing **Enter path…** alternative SHALL use the same default and writer. In both paths the confirmed filename extension, case-insensitive, SHALL select comma for `.csv` or TAB for `.tsv`. No in-app table or format choice SHALL intervene.

#### Scenario: Save dialog opens with correct defaults

- **WHEN** the user clicks **Export ratings…** in Preview & Export
- **THEN** the first dialog SHALL be the save dialog for `manifest_export.csv`, accepting both extensions.

#### Scenario: File written on confirmation

- **WHEN** a user confirms `ratings.CSV` or `ratings.TsV` through the native dialog or Enter path
- **THEN** the writer SHALL save one UTF-8 file at that path. Parsing it with the filename's delimiter SHALL recover the same header and rows through either save path.

#### Scenario: No file written on cancel

- **WHEN** the user cancels the save dialog or manual path entry
- **THEN** no file SHALL be created or overwritten.

### Requirement: CSV Value Escaping

Headers and values SHALL be written as UTF-8 with `\n` record endings. In both formats the writer SHALL normalize CRLF and CR to LF, prefix a TAB to strings starting with `=`, `+`, `-` or `@`, then double embedded quotes and enclose the field in double quotes if it contains a quote, LF or the active delimiter. Other fields SHALL be unquoted.

#### Scenario: A string value is written to CSV

- **WHEN** a label, comment or filename cell contains Unicode text, quotes, delimiters or line breaks
- **THEN** parsing the selected format SHALL recover one cell containing the normalized, formula-protected text without creating another record.

#### Scenario: Formula-like strings receive TAB protection before quoting

- **WHEN** the text is `=SUM(A1:A2)`
- **THEN** CSV SHALL emit `\t=SUM(A1:A2)` and TSV SHALL emit `"\t=SUM(A1:A2)"`, where `\t` denotes an actual TAB. CSV SHALL quote `"\t=SUM(1,1)"` because it contains a comma.

#### Scenario: Notes containing commas are quoted

- **WHEN** a reviewer's notes are `motion detected, partial coverage`
- **THEN** CSV SHALL write `"motion detected, partial coverage"` in that reviewer's comments cell.

#### Scenario: Notes containing double quotes are escaped

- **WHEN** notes contain `reviewer said "borderline"`
- **THEN** either format SHALL write `"reviewer said ""borderline"""`.

#### Scenario: Plain values not quoted

- **WHEN** notes contain `looks good`
- **THEN** either format SHALL write `looks good` without quotes.

### Requirement: Raw String Concatenation Implementation

The CSV export SHALL be implemented using raw TypeScript string concatenation without any CSV library dependency. The implementation SHALL reside in `src/lib/manifestCsvExport.ts`. Line endings SHALL use `\n` (Unix-style) for cross-platform consistency.

#### Scenario: No CSV library dependency

- **WHEN** `src/lib/manifestCsvExport.ts` is inspected
- **THEN** the file SHALL contain no `import` statements referencing CSV libraries (no `csv-stringify`, `papaparse`, `fast-csv`, etc.)

#### Scenario: Consistent line endings across platforms

- **WHEN** the CSV is exported on Windows, macOS, or Linux
- **THEN** the file SHALL use `\n` line endings throughout (no `\r\n`)

### Requirement: Rectangular visit and ASL run ratings table

CSV and TSV SHALL contain the same single header and the same data rows. In current roster order, each visit SHALL have one row immediately followed by one row per distinct real ASL run in canonical run order. Files, reviewers, processing placeholders and verdicts for absent targets SHALL NOT add rows.

#### Scenario: Read the ratings table

- **WHEN** a researcher opens the table for the current reviewer registry
- **THEN** the columns SHALL be exactly these, in order, with empty cells for absent values:

1. `Subject`, `Session`, `Run`, `Scan files`. Subject and session SHALL be the separate inventory labels, including leading zeros. `Session` is the participant visit (ExploreASL Visit); `Run` is the canonical ASL run (ExploreASL Session), blank on the visit. `Scan files` SHALL contain the target's actual BIDS-dataset-relative image paths with `/` separators: associated anatomy (T1w, T2w or FLAIR) and separate M0 images for a visit; its ASL images for a run. Paths SHALL be relative to the project root for BIDS-direct or to `rawdata` for converted projects. Multiple paths SHALL be joined by a literal newline in one quoted cell; on-disk names SHALL retain their spelling and padding.
2. For each registered reviewer in registry order, `Reviewer N (label) verdict`, `Reviewer N (label) reason`, `Reviewer N (label) comments`, where `N` is the one-based ordinal and `label` is the current reviewer label. The cells SHALL come from that reviewer's accepted original for this target: `pass` or `fail`, stored reason and stored notes, respectively. An unrated reviewer SHALL have three blank cells; duplicate labels SHALL still have distinct headers.
3. `Initial agreement`, `Final verdict`, `Resolution reason`, `Resolution comments`. On an eligible target rated by **every** registered reviewer, initial agreement SHALL be `unanimous` or `split` according only to the original statuses of two or more reviewers, and blank for a sole reviewer. Final verdict SHALL be the status of a valid recorded resolution for that target, otherwise the unanimous or sole status, otherwise blank. Resolution reason and comments SHALL come only from that recorded adjudication, never from a reviewer's original. No Info and incompletely rated targets SHALL retain any stored originals and leave all four final columns blank.

There SHALL be no score, count, QC metric, timestamp, group or summary columns, blank separator records, statistics footer or companion tables.

#### Scenario: Duplicate labels and multiple files do not multiply rows

- **WHEN** both reviewers are labeled `Alex` and visit `01` of subject `007` has anatomy, a separate M0 and two ASL echoes with `run-02` in their filenames
- **THEN** exactly two data rows SHALL repeat `007` and `01`: a visit row with blank `Run` and both visit paths, then run `2` with both actual ASL paths in one cell. Both rows SHALL have the triplets for `Reviewer 1 (Alex)` and `Reviewer 2 (Alex)` in that order.

#### Scenario: Missing images are not inferred

- **WHEN** a sessionless visit has `sub-007/anat/sub-007_T1w.nii.gz`, an M0 JSON sidecar and no ASL NIfTI in `perf/`
- **THEN** the visit row SHALL list only `sub-007/anat/sub-007_T1w.nii.gz`, without an invented session directory or run row. Shared anatomy SHALL keep its actual path on each associated visit; an included M0 volume SHALL NOT produce a separate filename.

#### Scenario: Agreement and adjudication stay on the reviewed target

- **WHEN** two reviewers pass the visit, both fail run 1 for different reasons, and split on run 2 before it is adjudicated Fail
- **THEN** the rows SHALL report `unanimous`/`pass`, `unanimous`/`fail` and `split`/`fail`, respectively. Both original run 1 reasons SHALL remain; only run 2 SHALL show the resolver's recorded reason or comments. Without its resolution, run 2's final verdict and resolution cells SHALL be blank.

#### Scenario: One reviewer supplies a final status without an adjudication

- **WHEN** a sole reviewer passes an eligible visit without a resolution
- **THEN** the row SHALL retain that reviewer's triplet and final `pass`, leaving initial agreement and resolution text blank.

#### Scenario: Incomplete or No Info inventory retains its originals

- **WHEN** a current visit or run is No Info (even with no ratings), or a registered reviewer is missing an original on an otherwise eligible target
- **THEN** the row SHALL still have the full width, preserving any originals but leaving the last four cells blank even if a resolution is stored. This serialization rule SHALL NOT relax the Preview gate.
