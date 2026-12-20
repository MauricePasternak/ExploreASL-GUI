# ExploreASL GUI glossary

## Scan identity

The [import hierarchy](docs/guide/import.md#subject-session-and-run) uses different names in the GUI and ExploreASL logs. Columns follow the order of entries in [`tokenOrdering`](src/lib/tokenizerUtils.ts).

|            | 1         | 2        | 3        | 4        |
| ---------- | --------- | -------- | -------- | -------- |
| GUI / BIDS | Subject   | Session  | Run      | Modality |
| ExploreASL | Subject   | Visit    | Session  | Scan     |
| Example    | `sub-001` | `ses-02` | `run-01` | ASL      |

- **`SubjectSession`** identifies one participant visit, e.g. `sub-001_02`. Use `SubjectInfo.subject` for participant identity rather than splitting the visit key.
- **[ASL run](openspec/specs/processing-backend/spec.md)**: one perfusion acquisition, potentially with several image files. An empty `perf/` directory can yield a placeholder in `aslRuns`. [QC](src/stores/manifestStore.ts) counts runs only when `hasASL` is true.
- **Metadata group**: visits that share acquisition settings. [BIDS Review](docs/guide/import.md#use-existing-bids-images) requires one group per visit. For DICOM import, the GUI compiles group settings into [`studyPar.json`](openspec/specs/studypar-compilation/spec.md).
- **Stale import**: the current configuration differs from the last successful import snapshot for that subject. [Staleness](openspec/specs/import-rerun/spec.md) is separate from whether the import succeeded.

## Project and processing

- **[`project.easl`](openspec/specs/project-store/spec.md)**: saved project state at the project root, including accepted parameter edits, visualization settings and reviewer decisions.
- **[`dataPar.json`](docs/guide/parameters.md)**: ExploreASL processing configuration written under `derivatives/ExploreASL/` when preparing a run. Optional field hints are not saved values. Both On and Off are explicit [switch choices](openspec/specs/data-par-editor/spec.md); native-space partial volume correction (PVC) starts Off in new projects.
- **[Processing run](docs/guide/processing.md)**: one launch of ExploreASL, distinct from an acquired ASL run. Structural targets are per visit, ASL targets per acquired run, and Population targets study-wide. A fresh `999_ready.status` records target completion, not a quality judgment.

## Measurements and review

- **[qCBF](docs/guide/visualization.md)**: quantified cerebral blood flow. In a [left join](openspec/specs/external-data-join/spec.md), the qCBF side is the selected Population statistics table. Its rows remain even when no external row matches the chosen keys.
- **[Quality control (QC) verdict](openspec/specs/manifest-qc-selection/spec.md)**: one reviewer's Pass or Fail for a visit or an acquired ASL run. Each needs its own decision. Neutral means unrated. No Info means a successful QC load had no entry for the visit; that visit and its runs are exempt.
- **[Manifest preview](docs/guide/manifest.md)** requires every reviewer to rate all eligible visits and runs, including filtered rows. Finish drafts and resolve disagreements first. Resolutions preserve original ratings.
- **[Study Parameters](openspec/specs/manifest-preview-export/spec.md)** reports distinct participants, visit entries and the sum of `aslRuns.length` per metadata group, including No Info.
- **QC Pass / Total**: visits with a final Pass divided by visits with a final Pass or Fail. Agreement uses original visit ratings. The [ratings table](openspec/specs/manifest-csv-export/spec.md) includes both visit and run rows.
- **[Visit pair review](openspec/specs/visit-pair-review/spec.md)**: a separate judgment about comparing two specific ASL runs from different visits of the same participant. It does not change QC verdicts or completion counts.
