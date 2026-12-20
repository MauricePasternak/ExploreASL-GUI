# metadata-grouping-ui Specification

## Purpose

Define metadata grouping display and assignment behavior during import.

## Requirements

### Requirement: Dynamic Display of Group Assignments

The `MetadataGrouping` component SHALL filter the current `subjectRows` state array by group and independently count distinct subject labels and distinct session labels for the "Scope / Target" summary. The session count SHALL NOT count subject-session rows or sum sessions across subjects.

#### Scenario: Displaying calculated assignments

- **WHEN** a metadata group has assigned rows `A/01`, `B/01`, and `B/02` in `subjectRows`
- **THEN** the UI list SHALL display "Assigned to 2 subjects (2 sessions)" instead of a regex string.

### Requirement: Override Group Creation Without Regex Fields

When creating an override `MetadataGroup`, the component SHALL create the group object with only `{ id, label, bidsParams }`. The component MUST NOT set `subjectRegExp` or `sessionRegExp` fields, as these have been removed from the schema. Group membership is determined solely by `subjectRows` `groupId` assignments.

#### Scenario: Creating an override group from selected rows

- **WHEN** the user selects rows and creates an override group
- **THEN** the new `MetadataGroup` object SHALL contain `{ id, label, bidsParams }` only, and the selected rows SHALL have their `groupId` updated to point to the new group.

### Requirement: Removal of Static Regex Display

The component SHALL NOT display static `subjectRegExp` and `sessionRegExp` values.

#### Scenario: Ignoring static group regex fields

- **WHEN** the `MetadataGrouping` component renders a metadata group
- **THEN** it SHALL ignore any static `subjectRegExp` and `sessionRegExp` fields, mapping the display to calculated values from `subjectRows` instead.

### Requirement: Removal of Regex Building on Override Creation

The component SHALL NOT build or set regex strings when creating override groups.

#### Scenario: Creating override without building regex

- **WHEN** an override group is created
- **THEN** `buildExactMatchRegex` SHALL NOT be invoked and the resulting group object SHALL NOT have group-level regexes.

### Requirement: MetadataGroupSchema and DerivedMetadataGroupSchema

Derived review groups SHALL extend the unchanged persisted metadata-group schema with acquisition display fields and subject/session membership, projecting back to the base schema on confirmation.

#### Scenario: Scanned groups enter review and are later persisted

- **WHEN** the import store or BIDS panel consumes derived metadata groups
- **THEN** derived fields and persistence projection SHALL satisfy this schema:

The existing `MetadataGroupSchema` (`{ id: string, label: string, bidsParams: BidsAslMetadataBaseSchema }`) is preserved unchanged.

`DerivedMetadataGroupSchema` SHALL be added, extending `MetadataGroupSchema`:

```typescript
export const DerivedMetadataGroupSchema = MetadataGroupSchema.extend({
  vendor: z.string(),
  sequence: z.string(),
  labelingType: z.string(),
  subjects: z.array(
    z.object({
      subjectLabel: z.string(),
      sessionLabels: z.array(z.string()),
    }),
  ),
});
export type DerivedMetadataGroup = z.infer<typeof DerivedMetadataGroupSchema>;
```

`DerivedMetadataGroup` is used in the `importStore` BIDS review slice (`detectedGroups: DerivedMetadataGroup[]`) and rendered by `BIDSReviewPanel`. On confirm, the store projects down to `MetadataGroup` (pick `id`, `label`, `bidsParams`) for persistence in `mappingState.metadataGroups`.

#### Scenario: DerivedMetadataGroup roundtrips

- **WHEN** `scan_bids_sidecars` returns a `SidecarGroup` with vendor/sequence/labeling_type/subjects
- **THEN** the frontend receives `DerivedMetadataGroup` with all display-only fields populated; `BIDSReviewPanel` can render vendor badge and subject list

#### Scenario: Confirm projects down

- **WHEN** user confirms BIDS review with 2 `DerivedMetadataGroup` entries
- **THEN** `mappingState.metadataGroups` contains 2 `MetadataGroup` entries with only `id`, `label`, `bidsParams`; `vendor`, `sequence`, `labelingType`, `subjects` are NOT persisted

### Requirement: Zod transforms for PulseSequenceType and Manufacturer

`BidsAslMetadataBaseSchema` SHALL use the optional string transforms in `src/lib/bids/normalize.ts` for `PulseSequenceType` and `Manufacturer`. They use case-insensitive substring matching followed by token-based Jaro-Winkler fuzzy matching at threshold 0.8, returning canonical values or `undefined` when unrecognized.

#### Scenario: PulseSequenceType normalization (ds000240)

- **WHEN** schema validates `PulseSequenceType: "3D_SPIRAL"` (ds000240 sidecar value)
- **THEN** transform returns `"spiral"`; downstream `bidsParams.PulseSequenceType === "spiral"`

#### Scenario: PulseSequenceType normalization of Siemens/GE variants

- **WHEN** schema validates `PulseSequenceType` with value `"ep2d"`, `"epfid2d1_64"`, `"pepolar"`, or `"tgse"`
- **THEN** `"ep2d"`, `"epfid2d1_64"`, and `"pepolar"` normalize to `"EPI"`, and `"tgse"` normalizes to `"GRASE"`

#### Scenario: Unrecognized PulseSequenceType dropped

- **WHEN** schema validates `PulseSequenceType: "unknown_readout"`
- **THEN** transform returns `undefined`

#### Scenario: Manufacturer normalization (SIEMENS longhand)

- **WHEN** schema validates `Manufacturer: "SIEMENS TrioTim"`
- **THEN** transform returns `"Siemens"`; downstream `bidsParams.Manufacturer === "Siemens"`

#### Scenario: GE longhand

- **WHEN** schema validates `Manufacturer: "GE MEDICAL SYSTEMS"`
- **THEN** transform returns `"GE_product"`

#### Scenario: Unrecognized manufacturer dropped

- **WHEN** schema validates `Manufacturer: "Canon Medical Systems"`
- **THEN** transform returns `undefined`; native vendor derivation falls back to `"UnknownVendor"`

### Requirement: summarizeAslContext helper

`summarizeAslContext` SHALL compact adjacent repeated tokens and alternating label/control pairs for review and manifest display while preserving raw persisted context.

#### Scenario: Raw ASL context is summarized for display

- **WHEN** review or manifest renders empty or comma-separated context
- **THEN** token grouping, repetition formatting, and raw-value preservation SHALL follow these rules:

`src/lib/bids/sidecar.ts` SHALL export `summarizeAslContext(raw: string | undefined): string`:

- undefined / empty → returns `""`
- Else: parse comma-separated tokens; run-length encode adjacent identical tokens, group alternating control-label/label-control pairs, and append `" x{count}"` for counts greater than 1 (omitting count suffix for count 1).

Example: `"control,label,control,label,m0scan,m0scan,label,control,label,control,deltam"` → `"control-label pair x2, m0scan x2, label-control pair x2, deltam"`.

Manifest §1 and `BIDSReviewPanel` parameter expansions use this summary form. Raw ASLContext persists in `mappingState.bidsParams.ASLContext` (preserves data for re-parsing / future tooling).

#### Scenario: ds000240 110-volume context summarized

- **WHEN** `summarizeAslContext` receives ds000240 sub-01's raw ASLContext string (10 m0scans followed by 50 alternating label-control pairs)
- **THEN** returns `"m0scan x10, label-control pair x50"`

#### Scenario: Undefined context returns empty

- **WHEN** `summarizeAslContext(undefined)` is called (e.g., skipped subject or missing aslcontext.tsv)
- **THEN** returns `""`

### Requirement: ASLContext persists raw in mappingState

When BIDS review confirms, `mappingState.metadataGroups[].bidsParams.ASLContext` SHALL contain the parsed raw ASLContext string only when every acquisition contributing to that group has the same context string. If contexts differ, the group field SHALL be omitted rather than copying the first acquisition's context. The schema's `ASLContext` field is `.nullish()`; missing applicable context skips the session at the native scan layer.

#### Scenario: Raw ASLContext persisted

- **WHEN** user confirms BIDS review for ds000240 with 1 group whose contributing acquisitions all share the same 109-token ASLContext string
- **THEN** `mappingState.metadataGroups[0].bidsParams.ASLContext` contains the raw 109-token string (full data preserved); `manifest §1` rendering displays the summarized form via `summarizeAslContext`

### Requirement: schemas updated for BIDS-spec M0Type value

`BidsAslMetadataBaseSchema.M0Type` SHALL use `z.enum(["Separate", "Included", "Absent", "Estimate"])`. The `"Integrated"` value (used in older iterations) is replaced by `"Included"` (BIDS-spec terminology). Files previously using `"Integrated"` must be updated to `"Included"` (pre-release breaking change; no migration).

The `refineBidsMetadata` superRefine is preserved (rules reference `"Included"` instead of `"Integrated"`).

#### Scenario: ds000240 sidecar M0Type validates

- **WHEN** schema validates `M0Type: "Included"` (ds000240 sidecar value)
- **THEN** validation passes (matches enum)

### Requirement: Bolus cut-off technique is free text

Native scan validation, persisted project metadata, form validation, and studyPar validation SHALL accept `BolusCutOffTechnique` as an optional string, not an exclusive enum. The editor SHALL allow free text and show `Q2TIPS`, `QUIPSS`, and `QUIPSSII` as examples. Supplied strings SHALL be preserved without substitution. Existing conditional presence and timing checks remain unchanged; accepting a name does not validate its scientific meaning.

#### Scenario: Non-example technique survives review and persistence

- **WHEN** otherwise valid metadata contains `BolusCutOffTechnique: "PICORE"`
- **THEN** native scan, modal editing, project save/reopen, and studyPar assembly SHALL preserve that string

#### Scenario: Non-string technique is rejected

- **WHEN** form or persisted project metadata supplies a number, boolean, array, or object for `BolusCutOffTechnique`
- **THEN** typed validation SHALL reject the non-string value

### Requirement: Bolus cut-off timings are independent of PLD volumes

Metadata validation SHALL interpret `BolusCutOffDelayTime` as saturation-pulse timings, not per-volume delays. Values SHALL be finite, non-negative, and monotonically increasing; existing seconds-range sanity checks remain applicable. Validation SHALL NOT require matching lengths or zero positions with `PostLabelingDelay`. Field instructions SHALL explain that Q2TIPS uses only the first and last saturation-pulse timings.

#### Scenario: Q2TIPS endpoints with scalar or multi-volume PLD

- **WHEN** otherwise valid PASL metadata specifies `BolusCutOffTechnique: "Q2TIPS"`, `BolusCutOffDelayTime: [0.7, 1.6]`, and either scalar PLD `1.8` or per-volume PLDs `[0, 1.8, 1.8, 2.0]`
- **THEN** modal saving, group validation, and studyPar validation SHALL accept the independent timing arrays

#### Scenario: Invalid saturation-pulse timings

- **WHEN** bolus cut-off timings contain negative or non-finite values, or decrease between successive pulses
- **THEN** validation SHALL report an error on `BolusCutOffDelayTime`

### Requirement: Optional total acquired pairs override

The default and override metadata forms SHALL expose `TotalAcquiredPairs` as an optional positive-integer input. Leaving it blank SHALL NOT prevent saving or advancing. Blank values SHALL be omitted from saved metadata and `studyPar.json`. Supplied values SHALL be preserved without deriving or replacing the count from `ASLContext`.

#### Scenario: Pair count left blank or cleared

- **WHEN** the user leaves Total Acquired Control–Label Pairs blank or clears a previously saved count
- **THEN** otherwise valid metadata SHALL save without a `TotalAcquiredPairs` key

#### Scenario: Explicit pair count

- **WHEN** the user enters `30` for Total Acquired Control–Label Pairs
- **THEN** the saved metadata and compiled studyPar entry SHALL contain `TotalAcquiredPairs: 30`, and reopening the form SHALL display `30`

#### Scenario: Invalid pair count

- **WHEN** a supplied pair count is zero, negative, fractional, or non-finite
- **THEN** metadata validation SHALL reject it

### Requirement: Explicit PASL bolus cut-off choice

For DICOM metadata groups and compiled studyPar entries, PASL SHALL require an explicit boolean `BolusCutOffFlag`. The editor SHALL offer Yes and No with a distinct unset state, SHALL preserve explicit false on save/reopen, and SHALL NOT infer a scientific choice or default an unset value to false. A true flag retains the existing technique and timing requirements. Sparse BIDS-direct base metadata SHALL NOT acquire these DICOM presence requirements.

#### Scenario: Unset versus explicit No

- **WHEN** PASL metadata has no bolus cut-off choice
- **THEN** saving and DICOM group/studyPar validation SHALL fail until the user explicitly chooses Yes or No; choosing No SHALL persist `BolusCutOffFlag: false`

### Requirement: Editable M0 estimate

When `M0Type` is `Estimate`, the editor SHALL show a required editable `M0Estimate` number input. DICOM metadata-group and studyPar validation SHALL require a positive finite numeric estimate without coercing strings. The base metadata schema SHALL type supplied estimates but allow their absence for sparse BIDS-direct metadata. `EchoTime`, `RepetitionTimePreparation`, and `TotalAcquiredPairs` remain optional.

#### Scenario: Estimate entered and reopened

- **WHEN** the user chooses Estimate and enters a positive finite estimate
- **THEN** saving and reopening SHALL preserve its numeric value and allow editing; missing, string, zero, negative, or non-finite estimates SHALL fail DICOM metadata-group/studyPar validation

### Requirement: ASL context has no empty entries

ASL context validation SHALL reject empty comma-separated entries, including leading/trailing commas and whitespace-only entries. Valid single-token contexts and comma-separated patterns SHALL remain accepted, with surrounding token whitespace preserved in the persisted string.

#### Scenario: Malformed context is rejected without rewriting valid context

- **WHEN** metadata contains `control,,label`, `,control,label`, or `control,label,`
- **THEN** metadata-group and studyPar validation SHALL reject it; `control`, `deltam`, and `control , label` with surrounding whitespace SHALL remain valid and unchanged
