## Context

See proposal.md. Rust owns accepted configuration and new-project defaults; generated TypeScript describes that contract. Existing schema-2 files legitimately omit optional settings and must remain readable without mutation. Existing user work removes SkipIfNoASL/FLAIR/M0 controls and must be preserved.

## Goals / Non-Goals

Make each scoped binary control request exactly its accepted displayed value, without a third state. No engine-default evaluator, blanket filling of all parameters, auto-migration on open, new IPC command, scientific Methods redesign, or new tests.

## Decisions

### Explicit native-owned scalar switch defaults

Use one native default set for new projects and expose it through the existing bindings generator for frontend display and confirmation. Explicit stored values always win. Scope is the 25 scalar Switch/FlagToggle controls offered by the parameter editor; it excludes all selectors (including Flat/Gaussian), tuple checkbox groups, advanced-visibility controls and hidden legacy SkipIfNo fields.

| Numeric 0/1 control       | Initial value |
| ------------------------- | ------------- |
| bRegisterM02ASL           | 0             |
| M0_conventionalProcessing | 0             |
| DELETETEMP                | 0             |
| motionCorrection          | 1             |
| bPVCNativeSpace           | 0             |
| bUseMNIasDummyStructural  | 0             |
| bRunLongReg               | 0             |
| bRunDARTEL                | 0             |
| bSegmentSPM12             | 0             |
| bHammersCAT12             | 0             |

| Boolean control                  | Initial value |
| -------------------------------- | ------------- |
| bUseExternalQuantification       | false         |
| bMaskingExternal                 | false         |
| bSpatialBASIL                    | false         |
| bInferT1BASIL                    | false         |
| bInferATTBASIL                   | false         |
| bCleanUpExternal                 | false         |
| bLesionFilling                   | false         |
| bAutoACPC                        | false         |
| enableMetadataGroupingCorrection | false         |
| bTopUp                           | false         |
| SaveCBF4D                        | false         |
| bWMH                             | false         |
| bFixResolution                   | false         |
| bAutomaticallyDetectFSL          | true          |
| bAutomaticallyDetectVABY         | true          |

These are explicit GUI policy, not a claim about engine defaults or scientific appropriateness. Unsupported legacy VABY/ATT flags retain their existing checkout-specific warnings.

Alternatives rejected: a three-state control violates user preference; copying all FIELD_METADATA defaults populates unrelated scientific parameters and creates competing native/frontend authority. Filling only the outbound request hides changed behavior from accepted project state.

### Existing sparse projects require explicit acceptance

Do not fill omitted values during parsing, inspection, activation, ordinary save or unrelated edits. For missing scoped values, the Parameters page displays a prominent notice explaining that displayed switch choices are proposed explicit overrides and must be confirmed before processing. Offer one explicit confirm action using the existing Parameters edit; merge missing defaults with existing explicit values and submit to the native configuration owner. Ordinary individual edits may resolve their own missing values but must not silently accept other missing choices. No mandatory confirmation when all scoped values already exist.

Block fresh processing submission while accepted scoped values are missing; fresh native admission must also reject missing accepted values, wrongly typed or missing submitted values, or submitted choices that disagree with accepted settings, including participants.correction, before any new run reservation, processing filesystem mutation or worker launch. Keep existing durable-record parsing, exact request retries, recovery and acknowledgements compatible with historical sparse requests; do not enforce fresh-admission policy in their shared record validator. Do not change general project validation to reject old sparse documents. Successful confirmation follows existing save/error/draft/lifecycle behavior, retains unrelated configuration and errors, and cannot mutate a replacement project through a stale response.

Alternatives rejected: auto-migration on open changes scientific choices without consent; rejecting old project files sacrifices compatibility; silently emitting newly selected values for old omitted controls reproduces the original hidden-choice defect.

### Keep ordinary assembly sparse

The existing assembler continues to preserve explicit false/zero and omit absent non-binary values; it must not inject defaults. New projects and explicitly confirmed old projects supply complete scoped binary values. Optional arrays, numeric/text fields, M0 source, Quality, engine selectors, kernels and hidden SkipIfNo controls retain their current semantics.

## Risks / Trade-offs

- Explicit Off disables prior data-dependent engine selection, notably TopUp/external quantification. Mitigation: truthful help and confirmation copy; document GUI policy, not scientific equivalence.
- Sparse old projects require one additional review action before rerunning. Mitigation: retain existing explicit settings and use existing edit/save flow; never rewrite on open.
- Defaults drift between Rust and controls. Mitigation: generated default data, no independent fallback table; remove obsolete hardcoded fallback authority.
- Broad default population could modify quantitative parameters or removed controls. Mitigation: fixed scalar control allowlist, sparse assembly unchanged, existing coverage migrated in place.
- Existing uncommitted work shares touched files. Mitigation: preserve removed skip controls, their existing regression expectations and the user-authored rendered-field specification wording.

## Single Authority & Retirement Plan

Native project configuration owns defaults and accepted choices. Generated frontend data is a projection, not an independent authority. Existing lease-aware edit/save logic owns persistence; processing admission owns launch safety.

| Superseded behavior                                         | Replacement                                                | Group | Verification                                           |
| ----------------------------------------------------------- | ---------------------------------------------------------- | ----- | ------------------------------------------------------ |
| Independent binary display fallbacks                        | Native-owned generated choices plus explicit stored values | 1     | Inspect parameter callers for competing defaults       |
| Untouched binary controls omitted from new-project requests | Explicit new-project initialization                        | 1     | Existing creation, persistence and assembly assertions |
| Sparse old-project processing without choice acceptance     | Explicit review and admission guard                        | 1     | Existing editor/processing/admission assertions        |
| Help describing hidden display/engine mismatch as normal    | Truthful explicit-choice help                              | 1     | Existing help/spec checks                              |

## Behavioral Test Migration

No new test declarations, cases, parameter rows, test files, fixtures or helper abstractions. Before editing tests, classify existing coverage as Preserve or Migrate against the affected invariant. Preserve sparse-file read-only and unrelated regression coverage. Adjust existing creation, parameter-display, acceptance, request and native-admission tests/assertions to exercise the new contract, including old sparse acceptance and explicit false/zero. Use existing tests for RED evidence where behavior changes; do not fabricate RED for unchanged behavior.

## Migration Plan

No schema migration. New projects receive explicit scalar switch settings. Existing sparse documents remain readable and unchanged until the user explicitly confirms missing choices or individually sets them. A request cannot use unaccepted values to bypass that review. Rollback of application code does not justify rewriting stored explicit user choices.
