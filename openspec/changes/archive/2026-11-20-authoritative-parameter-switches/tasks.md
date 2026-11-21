## 1. Authoritative two-state parameter controls

User-approved scope: proposal.md and design.md. Active delta specifications and updated canonical requirements must implement that contract without stronger guarantees. User forbids new tests: adjust existing cases/assertions only; no added cases, parameter rows, fixture/helper abstractions or test files. Preserve pre-existing user changes in GeneralSettingsSection and data-par-editor spec.

User-approved validation exception: after the parent explained that existing requirement paragraphs exceed OpenSpec's 500-character limit, the user answered "Ok" to leaving those existing paragraphs alone and completing this feature with normal code checks and independent review. Existing requirement-length warnings alone do not block this group. New requirement warnings and all other specification errors remain blocking; all code, formatting, type and test gates remain mandatory. Do not repair unrelated specifications or report repository-wide strict validation as passing.

- [x] 1.1 Inventory existing coverage against explicit-switch, sparse-read, acceptance and launch boundaries.
- [x] 1.2 Classify affected coverage as Preserve or Migrate before test edits.
- [x] 1.3 Update data-par-editor delta requirements for the approved contract.
- [x] 1.4 Synchronize canonical data-par-editor requirements without losing user edits.
- [x] 1.5 Update project-store delta requirements for creation and sparse compatibility.
- [x] 1.6 Synchronize canonical project-store requirements.
- [x] 1.7 Update processing-backend delta requirements for fresh admission and historical replay.
- [x] 1.8 Synchronize canonical processing-backend requirements.
- [x] 1.9 Update processing-store delta requirements for missing-choice submission rejection.
- [x] 1.10 Synchronize canonical processing-store requirements.
- [x] 1.11 Update processing-dashboard delta requirements for actionable readiness guidance.
- [x] 1.12 Synchronize canonical processing-dashboard requirements.
- [x] 1.13 Adjust existing native creation and admission assertions within the zero-new-tests budget.
- [x] 1.14 Adjust existing frontend parameter and processing assertions within the zero-new-tests budget.
- [x] 1.15 Run focused changed-behavior tests and record genuine RED or baseline evidence.
- [x] 1.16 Define native-owned scalar switch defaults in the existing project model.
- [x] 1.17 Initialize new-project configuration from native switch defaults.
- [x] 1.18 Expose native defaults through the existing bindings generator.
- [x] 1.19 Use generated choices in parameter controls.
- [x] 1.20 Display explicit switch choices in parameter summaries.
- [x] 1.21 Add missing-choice confirmation through the existing Parameters edit.
- [x] 1.22 Explain switch readiness on the Processing page.
- [x] 1.23 Reject frontend submission with missing accepted switch settings.
- [x] 1.24 Reject fresh native admission with missing or mismatching accepted choices.
- [x] 1.25 Update affected binary field help.
- [x] 1.26 Document explicit switch policy and sparse-project confirmation in README.md.
- [x] 1.27 Remove superseded independent binary fallback authority and audit callers.
- [x] 1.28 Regenerate existing bindings.
- [x] 1.29 Format only owned files.
- [x] 1.30 Validate canonical and active-change specifications under the user-approved existing-length-warning exception.
- [x] 1.31 Pass pnpm format:check on the candidate-final tree.
- [x] 1.32 Pass pnpm lint on the candidate-final tree.
- [x] 1.33 Pass pnpm typecheck on the candidate-final tree.
- [x] 1.34 Pass focused affected frontend and native tests.
- [x] 1.35 Pass pnpm test on the candidate-final tree.
- [x] 1.36 Receive independent read-only review with task evidence and all gates accounted for.

### Group 1 Evidence

- Status: complete under the user-approved existing-specification-length exception.
- Starting scope: HEAD 58e1c9d; three pre-existing modified files identified in proposal/design and preserved.
- Implementer: `ses_e514b24d6ffeHjtHvPxfTZOCmU` (implementation and full test handoff delivered; formatting blocker reported)
- Reviewer: `ses_e514db6a8ffeLB6crJ2GVwW325` (inventory; round 1 accepted coverage correction; round 2 read-only PASS)
- Test budget: zero new tests, cases, rows, fixtures or helpers; existing assertions only.
- Inventory disposition: reviewer identified 25 scalar Switch/FlagToggle controls; Flat/Gaussian selector remains optional. Fresh admission must compare accepted/submitted choices, while shared record validation and historical replay remain unchanged. These constraints are incorporated in design.md.
- Task evidence: 1.1–1.2 inventory and Preserve/Migrate classification delivered; 1.3–1.12 five active deltas and matching canonical updates authored; 1.13–1.14 existing creation, admission, parameter and processing assertions migrated; 1.16 `DataPar::switch_defaults`; 1.17 `config::defaults`; 1.18 existing `export_bindings.rs::export`; 1.19 generated choices used by parameter controls; 1.20 `DataParEditor::flagState`; 1.21 `confirmMissingSwitches` and Parameters notice; 1.22 `ProcessingStatusAlert`; 1.23 `processingStore::startProcessing`; 1.24 fresh `reserve_request_impl` and `ProcessingRequest::validate_switch_choices`; 1.25 affected `dataParFieldMetadata`; 1.26 README switch policy; 1.27 caller audit and unchanged sparse assembler; 1.28 `pnpm bindings:generate` with matching generated constant. Parent/reviewer verification remains pending.
- Historical RED evidence (1.15): `pnpm test:frontend src/components/parameters/PVCConfig.test.tsx` fails because unset PVC still displays On; `cargo test --manifest-path src-tauri/Cargo.toml transaction_installs_project_last_and_replays_result` fails because creation still stores zero rather than 25 scalar choices. These are expected changed-behavior failures, not candidate-final results.
- Specification validation evidence (1.30): strict active-change validation passes and non-strict canonical validation reports 43 passed. Strict canonical `pnpm spec:validate` retains 2 passed/41 failed, existing requirement-length warnings only. The user explicitly approved leaving existing long paragraphs alone; this is a scoped exception, not a claim that repository-wide strict validation passes. No unrelated specification cleanup is authorized.
- Test delta: 158 added test/helper lines beyond pre-existing user work, including 10 confirmation-payload assertion lines within the parent-approved additional-12-line allowance; no added test declarations, cases, rows, files, fixture/helper abstractions or deleted tests. Existing helpers were adapted; declaration counts unchanged. This bounded line-budget exception does not authorize new tests, cases, rows or helpers.
- Coverage retirement: creation, PVC/default display, parameter confirmation, processing readiness/submission and fresh native admission -> Migrate; sparse persistence, historical replay, assembly, drafts, visibility and hidden skip invariants -> Preserve; Methods fixtures explicitly retain the previously exercised AC-PC-On behavior. No blanket test deletion or fixture normalization of historical sparse behavior.
- Parent audit: status/stat and core native/default/confirmation diffs remain within approved scope. Original user skip-control removal and rendered-field spec wording remain preserved. Active change artifacts are locally ignored but present; canonical spec changes are tracked.
- Implementer-reported candidate checks: owned formatting, `git diff --check`, `pnpm lint` and `pnpm typecheck` pass; focused frontend 77 files/751 tests, processing native 127 tests and project native 86 tests pass; `pnpm test` passes 150 frontend files/1,528 tests and 568 native unit tests plus remaining package checks. No new code review requested while formatting is blocked.
- Formatting disposition (1.31): parent reproduced `pnpm format:check` failure solely for `.playwright-cli/page-2026-11-02T23-34-23-151Z.yml`, already ignored by the user's global Git ignore. User answered "Yes" to adding `.playwright-cli/` to `.prettierignore`; parent applied that one line, leaving the generated file untouched. Parent reran `pnpm format:check` and both frontend/backend formatting pass; this is an approved configuration fix, not a formatting waiver.
- Parent candidate-final verification: `pnpm lint`, `pnpm typecheck`, `git diff --check`, `pnpm exec openspec validate authoritative-parameter-switches --strict --no-interactive`, `pnpm exec openspec validate --specs --no-interactive --json` (43/43 valid), and `pnpm spec:doctor` (healthy) all pass. Parent `pnpm test` completed successfully: 150 frontend files/1,528 tests, 568 native unit tests, execution-runtime package checks and doc tests pass. Exact full-test log: `/home/mpasternak/.local/share/opencode/shell/63f1b7f2c3f9a33a4f84f02f73519f12985c39e1/sh_1aee84f37001GuTsgzRsLs2i0Q.out`. Source/tests did not change between implementer focused passes and parent final checks.
- Review round 1: `ses_e514db6a8ffeLB6crJ2GVwW325` returned CHANGES_REQUESTED, read-only, no files changed. One accepted coverage finding: existing `dataParFlow.test.tsx` integration case injects a correct merged response but never asserts the first confirmation request payload; a defaults-only request would go undetected. Parent verified existing fixture includes explicit bTopUp true/FSL false and accepted the smallest correction: assert first accept_project_edit values exactly match `{ ...PARAMETER_SWITCH_DEFAULTS, ...fields }`. No runtime defect or additional blocker identified; all prior gates accounted for.
- Correction evidence (1.14, 1.21): `src/integration/dataParFlow.test.tsx:80–89` now asserts the first native confirmation request has kind parameters and exact merged values `{ ...PARAMETER_SWITCH_DEFAULTS, ...fields }`; the existing fixture includes TopUp true and FSL false against opposite policy defaults. Parent verified those assertions in place; production/source scope unchanged. No added cases or helpers.
- Refreshed correction-tree checks: implementer reports owned-test formatting, `git diff --check`, focused `pnpm test:frontend src/integration/dataParFlow.test.tsx` (2 tests), `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (1,528 frontend tests; 568 native tests plus package/doc checks), strict active-change validation and canonical non-strict validation (43/43) all pass. Strict canonical length warnings remain the explicitly approved exception, not a pass claim. Parent independently reran `git diff --check` and audited status; only approved test assertion changed since round 1.
- Review and task 1.36: round 2 bounded re-review PASS; the sole accepted confirmation-payload blocker is resolved, no directly caused regressions found, no reviewer writes. Reviewer accounts for every task/evidence row and refreshed mandatory gate, subject only to the explicit existing-spec-length exception. No remaining findings or arbitration required; sealed verification not needed. Parent marked the complete group together after this clean review.
