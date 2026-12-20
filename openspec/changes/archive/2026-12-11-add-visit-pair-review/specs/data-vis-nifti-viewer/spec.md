## ADDED Requirements

### Requirement: Exact standard-space run coverage for difference viewing

The native `niivue://` protocol SHALL serve the exact run's read-only **BrainMaskProcessing** volume within the active project's `derivatives/ExploreASL/Population/`. `niivue://localhost/BrainMaskProcessing/{participant_id}/{run}` SHALL resolve `BrainMaskProcessing_{participant_id}_{run}.nii` then `.nii.gz`, accepting the qCBF route's optional run extension. Existing qCBF/rT1 routes SHALL retain their behavior.

#### Scenario: Two visits supply different masks

- **WHEN** the compared run is `sub-014_week12/ASL_2` and only its gzip mask exists
- **THEN** the protocol SHALL serve `Population/BrainMaskProcessing_sub-014_week12_ASL_2.nii.gz`. If that mask is removed, the exact request SHALL return unavailable; no sibling run, native-space file or template SHALL substitute.

#### Scenario: Scope of a mask request

- **WHEN** a mask request omits the run, contains an invalid path component, resolves outside the active project's Population directory, or has no active project
- **THEN** the protocol SHALL NOT serve any bytes from a substituted or outside file. Missing exact resources SHALL produce the existing not-found behavior.
