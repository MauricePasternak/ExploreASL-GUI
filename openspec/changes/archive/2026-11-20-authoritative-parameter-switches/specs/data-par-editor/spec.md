## ADDED Requirements

### Requirement: Authoritative scalar switches

The 25 scalar Switch/FlagToggle controls SHALL display two states using native-owned defaults projected through existing bindings, with explicit stored values taking precedence. These choices SHALL be GUI policy, not claims about scientific appropriateness or universal engine defaults. Sparse projects SHALL require explicit acceptance of missing choices before fresh processing. Summaries SHALL describe displayed choices without a third default state.

#### Scenario: Sparse project confirms choices

- **WHEN** the user explicitly confirms missing switch choices in Parameters
- **THEN** native acceptance SHALL store the missing proposed values while preserving all explicit and unrelated settings
- **AND** Parameters SHALL prominently explain that missing displayed choices are proposed explicit overrides, with one explicit confirmation action submitting only missing defaults merged with accepted values through the existing Parameters edit
- **AND** inspection, opening, ordinary save, unrelated edits and individual switch edits SHALL NOT fill other missing choices
- **AND** complete configurations SHALL NOT require confirmation
- **AND** assembly SHALL preserve explicit false/zero without injecting defaults

#### Scenario: New project uses explicit choices

- **WHEN** a new project reaches Parameters
- **THEN** PVC SHALL display Off and all scoped switches SHALL have typed explicit values matching the native policy
- **AND** new projects SHALL store numeric 0/1 for bRegisterM02ASL, M0_conventionalProcessing, DELETETEMP, motionCorrection, bPVCNativeSpace, bUseMNIasDummyStructural, bRunLongReg, bRunDARTEL, bSegmentSPM12 and bHammersCAT12; only motionCorrection SHALL initially be 1
- **AND** boolean bAutomaticallyDetectFSL and bAutomaticallyDetectVABY SHALL initially be true; bUseExternalQuantification, bMaskingExternal, bSpatialBASIL, bInferT1BASIL, bInferATTBASIL, bCleanUpExternal, bLesionFilling, bAutoACPC, enableMetadataGroupingCorrection, bTopUp, SaveCBF4D, bWMH and bFixResolution SHALL initially be false
- **AND** selectors including Flat/Gaussian, numeric/text fields, arrays, tuple checkboxes, advanced visibility and hidden SkipIfNo fields SHALL remain outside this policy

#### Scenario: Confirmation fails or becomes stale

- **WHEN** confirmation fails or a replacement project activates before its response
- **THEN** shared error/unsaved behavior SHALL apply only to the originating lifecycle and unrelated drafts SHALL remain intact
- **AND** confirmation SHALL preserve unrelated values, drafts and errors and follow shared pending, save, failure and lifecycle rules; a stale response SHALL NOT mutate a replacement project

## MODIFIED Requirements

### Requirement: Field metadata constant

The system SHALL define `FIELD_METADATA` for field labels, help, hints and non-switch defaults. Scalar switch choices SHALL come only from native-owned defaults projected through the existing bindings generator. Parameter components SHALL own section placement, basic/advanced grouping, widget selection and conditional visibility without duplicating those descriptors in `FIELD_METADATA`. Descriptions SHALL match operative meanings and units in the audited ExploreASL checkout `6dafdba4cd2333eede4525d05f110b1cfa3f63c6`, identified by `VERSION_2.0.0_BETA`; this SHALL NOT imply support across all releases. Hints SHALL distinguish explicit GUI policy from fixed or data-dependent MATLAB defaults. Metadata hints SHALL NOT populate unset processing fields.

FSL help SHALL describe the explicit initially on choice and MATLAB's automatic search when no FSL directory is already available. Lesion-filling help SHALL distinguish the explicit initially off choice from MATLAB's true default when unset. VABY discovery help SHALL state that the audited checkout does not implement automatic discovery and requires configured `x.external.VABYdir` for requested VABY quantification; existing discovery flag values SHALL remain preserved. Legacy ATT inference SHALL retain its checkout-specific unsupported warning.

#### Scenario: Toggle field metadata

- **WHEN** `bTopUp` metadata is accessed
- **THEN** help SHALL explain that the explicit initially off choice overrides automatic data-dependent TopUp selection

### Requirement: PVC conditional reveal

PVC SHALL initially be explicitly Off for new projects; missing values in existing sparse projects SHALL display proposed Off without mutation until explicit acceptance. When displayed on, advanced controls SHALL reveal the optional `bPVCGaussianMM` selector and three-dimensional kernel. Flat kernel dimensions SHALL use voxels and `[5, 5, 1]`; Gaussian FWHM SHALL use mm and `[10, 10, 4]` when no explicit kernel exists. Explicit kernels SHALL survive shape changes. Current persisted PVC flags SHALL use numeric 0/1 only; legacy boolean normalization SHALL not occur during project reading.

#### Scenario: User enables PVC without Gaussian

- **WHEN** PVC is enabled without Gaussian mode
- **THEN** the unset kernel display SHALL show `[5, 5, 1]` in voxels

#### Scenario: User enables Gaussian PVC

- **WHEN** Gaussian mode is enabled without an explicit kernel
- **THEN** the display SHALL show `[10, 10, 4]` in mm without injecting an unset kernel

#### Scenario: Boolean PVC flag is rejected rather than normalized

- **WHEN** a current project document contains `bPVCGaussianMM = true` or `false`
- **THEN** parsing SHALL reject that field rather than normalize it to numeric 1 or 0

### Requirement: Ghost placeholder defaults

Persisted processing fields SHALL remain optional for sparse-project compatibility. Non-switch empty inputs SHALL display a hint from `FIELD_METADATA.defaultHint` without writing its value. Hints SHALL qualify magnetic-field-dependent relaxation constants and other data-dependent choices instead of asserting universal runtime defaults. Clearing a field to undefined SHALL omit it from outbound JSON; an explicitly stored empty array SHALL remain defined and SHALL be emitted. In particular, clearing the `DataTypes` text input SHALL store `[]`, not undefined, and processing assembly SHALL preserve `x.S.DataTypes = []`. Scalar switch acceptance SHALL follow Authoritative scalar switches; selectors, arrays, numeric fields and hidden SkipIfNo fields SHALL remain optional.

#### Scenario: User sees default for T1blood

- **WHEN** T1blood field is empty
- **THEN** its placeholder SHALL identify 1650 ms as a 3 T reference and SHALL NOT write that value to state

#### Scenario: User clears a field

- **WHEN** user clears the T1blood input
- **THEN** state SHALL become undefined, the hint SHALL reappear and outbound JSON SHALL omit T1blood

#### Scenario: Clearing DataTypes preserves an explicit empty array

- **WHEN** the user clears the `DataTypes` text input
- **THEN** accepted state and `.easl` SHALL retain `DataTypes = []` and outbound JSON SHALL contain `x.S.DataTypes = []`

### Requirement: (?) Tooltip pattern for field labels

Each rendered processing field SHALL display an information icon with metadata help in a multiline tooltip. Help SHALL distinguish WMH ROI inclusion from segmentation, numeric M0 scalar calibration from an image, relative t-statistic improvement from a Z-score, and absolute motion threshold in mm from signal intensity. Providing absolute threshold 0 SHALL NOT be described as disabling fixed-threshold removal. Registration contrast choices SHALL describe 0 as control-to-T1w, 1 as CBF/PWI-to-pseudoCBF, 2 as automatic combined registration and 3 as combined registration with forced CBF attempts.

#### Scenario: User hovers over bTopUp label

- **WHEN** user hovers over the TopUp information icon
- **THEN** help SHALL describe explicit Off overriding automatic selection, including reversed phase-encoding scans and session-merging exceptions

#### Scenario: User inspects WMH ROI help

- **WHEN** user inspects `bWMH` help
- **THEN** it SHALL explain inclusion of existing WMH voxels in ROI masks, not WMH detection
