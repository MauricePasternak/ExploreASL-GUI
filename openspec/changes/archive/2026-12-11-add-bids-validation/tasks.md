<!-- Main maintains current evidence, not an append-only log. Replace superseded proofs and invalidate affected completion claims when the candidate changes. Keep historical RED/baseline observations distinct from current results. -->

Follow [reviewed groups](../../schemas/spec-driven-reviewed-groups/README.md). Each numbered group receives a fresh `openai-implementer` session and a separate fresh read-only `openai-code-reviewer` session; neither session serves another group. Run groups sequentially. Main alone updates these checkboxes after task evidence, all mandatory checks, and clean independent review. No commits without user confirmation.

Before dispatch, preserve the existing dirty tree and record the group's baseline and owned paths. Before test edits, deliver `existing coverage -> surviving invariant -> Preserve | Migrate | Delete | Consolidate -> requirement`. Obtain parent approval before exceeding three new behavioral cases or 150 added test lines, introducing fixtures/helpers, or deleting a test file. No replacement system or retired production path is planned.

User steering during Group 2: keep tests minimal; budget approvals are ceilings, not targets. Reuse existing assertions and add only genuinely missing behavioral coverage. Do not add exhaustive scenario matrices, test scaffolding, or duplicate permutations; preserve existing regressions.

## 1. Expose the pinned validator through typed native IPC

Envelope: [local source selection](specs/bids-validation/spec.md#requirement-local-validation-uses-the-current-source-dataset), [findings versus operation errors](specs/bids-validation/spec.md#requirement-findings-and-operation-failures-remain-distinct), and native portions of project isolation/advisory behavior. Own the Cargo dependency/lockfile, native BIDS validation module and registration, generated bindings, and bounded native checks. Inspect `bids/tests/commands.rs`, project ownership/activation coverage, `bindings_test.rs`, and the fork's existing `tests/library.rs`; preserve ASL discovery and scientific execution authority.

- [x] 1.1 Inventory native root-selection, generation, report-conversion, and binding coverage.
- [x] 1.2 Classify affected native coverage by surviving requirement.
- [x] 1.3 Deliver the smallest missing behavioral check and its test-budget disposition.
- [x] 1.4 Add the exact Git revision dependency to `src-tauri/Cargo.toml`.
- [x] 1.5 Resolve that dependency into `src-tauri/Cargo.lock`.
- [x] 1.6 Declare the owned Specta report and issue DTOs in the native BIDS validation module.
- [x] 1.7 Extend the approved native check for the uncovered root/report boundary.
- [x] 1.8 Observe focused native behavioral RED without claiming a compile failure proves behavior.
- [x] 1.9 Capture native generation, source kind, and retained project ownership for validation.
- [x] 1.10 Resolve BIDS-direct root versus the real project-contained DICOM `rawdata/` target.
- [x] 1.11 Reject validation starts during active scientific mutation or required external-stop confirmation.
- [x] 1.12 Call `validate_path` with whole-dataset defaults on a blocking worker.
- [x] 1.13 Convert the serialized report envelope while preserving `codeMessages` and optional issue fields.
- [x] 1.14 Attach counts and correct validator/fork/schema/BIDS identity to the report.
- [x] 1.15 Expose the operation through the existing structured command error boundary.
- [x] 1.16 Register `validate_bids_dataset` in the shared command registry.
- [x] 1.17 Regenerate bindings with `pnpm bindings:generate`.
- [x] 1.18 Observe focused native GREEN for the approved behavior and surviving ownership checks.
- [x] 1.19 Audit for a single library-backed command with no CLI fallback or rule duplication.
- [x] 1.20 Format-write only Group 1 owned files.
- [x] 1.21 Pass `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, affected native tests, and `pnpm test` on the candidate-final tree.

### Group 1 Evidence

- Status: complete
- Starting scope: existing dirty tree captured in `/tmp/opencode/bids-validation-baseline-6u2mtkt9`; tracked patch SHA-256 `d4407825acc54403b84d3c4c74e809ec897a7dd5216d1eed5126cde3d8056d8d`. Own only Group 1 native dependency/validation/registration/bindings and approved focused coverage; preserve all other tracked and untracked work.
- Implementer: `ses_de543016fffeKaT8E0rp9tgSxs` (Group 1 only)
- Reviewer: `ses_de538d8c1ffezpnl8ofrVrHGlW` (Group 1 only)
- Test retirement: Preserve native BIDS detection/inheritance/grouping and byte-preservation tests, project ownership/status activation and directory-identity checks, runtime lifecycle/admission coverage, and upstream library/parity checks. Consolidate missing validation routing/report/admission coverage in `bids/tests/commands.rs`; extend the existing command registry assertion. No migrations, deletions, or new fixture/helper abstraction.
- Test-budget disposition: parent approved eight distinct native cases (BIDS root/report fidelity; DICOM root with settled unacknowledged terminal import; expired generation; missing rawdata; foreign rawdata symlink; active import; active processing; external-stop confirmation), at most 150 added test lines including the registry extension. Existing primitive tests do not exercise the new validation boundary.
- Task evidence: 1.1–1.3 approved inventory/retirement map and eight-case disposition; 1.4–1.5 exact Git dependency/lock revision `21e177f2e7de556401ddd9a510b8df3bb19d3bf7`; 1.6 `bids/validation.rs::{BidsValidationSeverity,BidsValidationIssue,BidsValidationIssues,BidsValidationReport}`; 1.7–1.8 two consolidated command tests, historical compiling RED for expired generation and wrong DICOM target (`/tmp/opencode/bids-validation-group1/red.log`); 1.9–1.12 `validate_for_state` and `ensure_validation_admitted` capture native identity, reject unsafe target/scientific mutation, and invoke whole-dataset defaults on a blocking worker; 1.13 serialized-envelope conversion preserves catalog/optional fields; 1.14 `VALIDATOR_REVISION`, `VALIDATOR_VERSION`, bundled schema context and counts; 1.15 `validate_bids_dataset` structured error boundary; 1.16 `bindings.rs::command_registry` and existing registry assertion; 1.17 `pnpm bindings:generate`; 1.18 focused native GREEN; 1.19 authority audit; 1.20 scoped Rust formatting and generated TypeScript exporter; 1.21 final checks below.
- Verification: implementer passed `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test:backend bids::` (95), `pnpm test:backend project::` (86), `pnpm test:backend import::tests::status` (6), `pnpm test:backend processing::tests::runs` (6), `pnpm test:backend bindings::` (3), and `pnpm test` (1,569 frontend; 573 application-native plus runtime tests). Logs and group-only patch in `/tmp/opencode/bids-validation-group1/`. Installed Node 24 PATH corrected an initial Node 18 startup failure; no repository repair or waived gate. Parent `git diff --check` clean and unrelated tracked/manifest contents match baseline. Review fingerprint: `/tmp/opencode/bids-validation-group1/review-fingerprint.json`.
- Review triage: no blocking or optional findings
- Arbitration: not needed
- Sealed verification: not needed
- Review: round 1 clean PASS; reviewer audited gates from logs, zero writes. Parent verified unchanged source fingerprints across review.

## 2. Add transient validation state and both automatic import triggers

Envelope: [BIDS-direct automatic checks](specs/bids-validation/spec.md#requirement-bids-direct-review-validates-automatically-and-independently), [committed DICOM output](specs/bids-validation/spec.md#requirement-dicom-validation-follows-settled-committed-output), [manual action](specs/bids-validation/spec.md#requirement-manual-reruns-share-the-automatic-validation-path), and [project-scoped state](specs/bids-validation/spec.md#requirement-validation-is-transient-and-project-scoped). Own the runtime-only validation slice/action, BIDS scan-trigger wiring, DICOM coordinator trigger, and bounded store/coordinator checks. Inspect `importStore.test.ts`, `importTerminalCoordinator.test.ts`, `projectLifecycle.ts`, import event tests, and existing terminal replay paths. Group 3 owns report presentation; do not change import success, metadata schema, saved project format, or listener ownership.

- [x] 2.1 Inventory equivalent latest-request, lease, reset, partial-commit, and terminal-replay coverage.
- [x] 2.2 Classify affected store/coordinator coverage by surviving requirement.
- [x] 2.3 Deliver the smallest missing behavioral checks and their test-budget disposition.
- [x] 2.4 Extend approved store/coordinator checks for the uncovered advisory lifecycle boundary.
- [x] 2.5 Observe focused frontend behavioral RED with the approved checks.
- [x] 2.6 Add runtime-only validation status, result/error, request identity, and automatic-run identity to `importStore`.
- [x] 2.7 Implement the shared generated-command action through admitted project-task thunks.
- [x] 2.8 Guard result and error delivery with the current lease and latest request.
- [x] 2.9 Deduplicate in-flight validation requests.
- [x] 2.10 Reset validation state through the existing import/project reset.
- [x] 2.11 Invalidate prior report delivery when a new DICOM import is reserved.
- [x] 2.12 Start validation independently alongside initial BIDS metadata scanning.
- [x] 2.13 Request fresh validation for explicit BIDS metadata retry or re-scan.
- [x] 2.14 Capture qualifying terminal committed-output evidence before DICOM acknowledgement clears the run ID.
- [x] 2.15 Request post-reconciliation validation outside the terminal save/ack failure path.
- [x] 2.16 Deduplicate DICOM automatic requests by activation and run identity.
- [x] 2.17 Expose the existing scientific-work admission reason for the manual validation action.
- [x] 2.18 Observe focused GREEN for store/coordinator checks and surviving import event/replay coverage.
- [x] 2.19 Audit that validation state is absent from saved project metadata and phase/admission authority.
- [x] 2.20 Format-write only Group 2 owned files.
- [x] 2.21 Pass `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, affected frontend tests, and `pnpm test` on the candidate-final tree.

### Group 2 Evidence

- Status: complete
- Starting scope: accepted Group 1 plus existing user changes; baseline `/tmp/opencode/bids-validation-group2-baseline`, tracked patch SHA-256 `1b46fd634d1b39e815a1befa6f01cbcc6aab5ce54226a9ed3b9c44fd56401670`. Own transient validation/action and BIDS/DICOM triggers, approved focused frontend coverage; preserve Group 1 and all unrelated work.
- Implementer: `ses_de536277cffegKREY2b8iktTaG` (Group 2 only)
- Reviewer: `ses_de52c239effeBUIuxS0MDulUKX` (Group 2 only)
- Test retirement: Preserve staging preflight, metadata scan freshness/reset, import partial-commit outcomes, coordinator save/ack retry and stale lease, import event/listener authority, project-task admission/draining and existing BIDS/DICOM interaction invariants. Consolidate new validation assertions into existing scan/replay/reset cases plus bounded store-action/admission coverage. No migrations, deletions, or new fixture/helper abstraction.
- Test-budget disposition: user minimum-test steering applied below the approved ceiling: six new executions plus extensions to five existing tests, 151 added lines total across two existing files, no fixtures/helpers/deletions. Implementer removed redundant admission/error/trigger cases. Remaining checks cover action lifecycle/freshness/reservation invalidation and committed versus zero-commit replay; existing scan/reset/retry/confirmation cases carry trigger assertions.
- Task evidence: 2.1–2.3 approved inventory/retirement and minimized budget disposition; 2.4–2.5 existing store/coordinator extensions and historical behavioral RED (zero validation calls for scan-failure/retry and terminal replay; corrected invalid fixture not counted as RED); 2.6 `BidsValidationState`; 2.7 `runBidsValidation` registered thunk; 2.8 captured lease/native generation/source/request guard; 2.9 `validationTask` in-flight deduplication; 2.10 `resetImport`; 2.11 `bindImportRunSnapshot` preparing identity invalidation; 2.12–2.13 independent validation from `startBidsScan` and existing retry/rescan delegation; 2.14 `reconcileImportTerminal::qualifies` before acknowledgement; 2.15 post-reconciliation continuation outside save/ack error handling; 2.16 activation/run `automaticKey`; 2.17 `bidsValidationDisabledReason`; 2.18 focused GREEN; 2.19 scoped reference audit confirms no persisted fields or phase authority; 2.20 four-path Prettier; 2.21 checks below.
- Verification: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, affected eight-file frontend suite (163 tests), and `pnpm test` (1,575 frontend; 573 application-native plus runtime tests) passed. Logs `/tmp/opencode/bids-group2-{baseline,red,owned-format,format,lint,typecheck,focused,full,preservation}.log`. Parent confirmed only four intended tracked deltas versus Group 2 baseline, unchanged Group 1 fingerprints, and clean `git diff --check`. Review fingerprint `/tmp/opencode/bids-group2-review-fingerprint.json`.
- Review triage: no blocking or optional findings
- Arbitration: not needed
- Sealed verification: not needed
- Review: round 1 clean PASS; reviewer audited gates from logs, zero writes. Parent verified unchanged Group 1 and Group 2 source fingerprints across review.

## 3. Present the shared report in both import arms

Envelope: [readable advisory reports](specs/bids-validation/spec.md#requirement-findings-are-advisory-and-readable), manual reruns, BIDS scan edge states, and DICOM terminal-summary presentation. Own `BidsValidationPanel`, its two mounts, bounded interaction checks, import documentation, and native desktop observations. Inspect `BIDSReviewPanel.test.tsx`, `ImportExecution.test.tsx`, existing Mantine report/table patterns, and local mount cleanup. Preserve metadata edits and original confirmation/navigation behavior. No landing-page or processing-launch integration.

- [x] 3.1 Inventory existing BIDS edge-state, confirmed-summary, DICOM summary, and report-control coverage.
- [x] 3.2 Classify affected interaction coverage by surviving requirement.
- [x] 3.3 Deliver the smallest missing UI checks and their test-budget disposition.
- [x] 3.4 Extend approved interaction checks for shared report visibility and manual action.
- [x] 3.5 Observe focused frontend behavioral RED with the approved checks.
- [x] 3.6 Create the shared validation panel's not-run and running presentation.
- [x] 3.7 Render operation errors separately from successful finding reports.
- [x] 3.8 Render error/warning totals and dependency/schema identity.
- [x] 3.9 Render code explanations and contextual issue messages as wrapped plain text.
- [x] 3.10 Paginate finding rows without discarding report data.
- [x] 3.11 Connect the manual validation control and scientific-work disabled reason.
- [x] 3.12 Include beta/advisory wording and the no-findings copy.
- [x] 3.13 Mount the shared panel outside BIDS Review's scan-result conditional.
- [x] 3.14 Mount the shared panel in the DICOM import summary.
- [x] 3.15 Document automatic/manual validation in `docs/guide/import.md` without rewriting existing guidance.
- [x] 3.16 Observe focused UI GREEN while retaining confirmation, label-edit, and DICOM outcome behavior.
- [x] 3.17 Rebuild the desktop containing the new native dependency.
- [x] 3.18 Observe automatic BIDS validation and manual rerun on a disposable local dataset copy.
- [x] 3.19 Observe the DICOM report/manual action using settled native committed-output evidence.
- [x] 3.20 Record responsive large-report navigation and wrapped text in the rebuilt desktop.
- [x] 3.21 Close the disposable desktop test window.
- [x] 3.22 Audit a single report/action path and unchanged acquisition/processing gates.
- [x] 3.23 Format-write only Group 3 owned files.
- [x] 3.24 Pass `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, affected UI tests, and `pnpm test` on the candidate-final tree.

### Group 3 Evidence

- Status: complete
- Starting scope: accepted Groups 1–2 plus existing user work; baseline `/tmp/opencode/bids-validation-group3-baseline`, tracked patch SHA-256 `f77e07afa68daf33d34908ba02c082b6f4e7883366392cea03ad0dcc40783e7a`. Own shared panel/mounts, approved minimal interaction coverage, additive import documentation and desktop verification.
- Implementer: `ses_de5297335ffeBeoybpOCNEfLAX` (Group 3 only)
- Reviewer: `ses_de51da485ffez8a84QgUeoBR41` (Group 3 only)
- Test retirement: Preserve existing BIDS loading/error/empty recovery and confirmed metadata behavior, DICOM summary/history/native outcomes, local mount cleanup, and accepted Groups 1–2 coverage. Consolidate panel visibility/manual/pagination assertions in existing interaction tests; no new suite, fixture/helper, or deletion.
- Test-budget disposition: actual zero new test executions, 80 added lines (78 BIDS and 2 DICOM), no helpers/fixtures/deletions. Existing interaction cases cover panel visibility, error/running/no-findings copy, manual action, bounded pagination and reactive disabled presentation; accepted native/store coverage is reused. Parent-approved desktop 3.19 uses genuine native historical committed-artifact audit plus manual report, not live automatic replay.
- Task evidence: 3.1–3.3 approved inventory/retirement/minimal budget; 3.4–3.5 existing interaction extensions and historical RED (5 failed/50 passed, missing report/control); 3.6–3.12 `BidsValidationPanel.tsx` states, structured errors, counts/identity, code catalog/context/optional fields, fixed 50-row slice, manual action/disabled reason and beta/no-findings copy; 3.13 sibling mount outside `BIDSReviewPanel::renderContent`; 3.14 `ImportExecution` mount independent of transient summary; 3.15 additive eight-line guide section; 3.16 affected suite GREEN; 3.17 rebuilt E2E desktop; 3.18 real copied ds000240 automatic/manual results (11 errors/300 warnings, target `.`); 3.19 copied DICOM native history audit (3 completed subjects) and real manual/revisit report (18 errors/239 warnings, target `rawdata`); 3.20 native 600x900 wrapped text and pagination observed 301–311 then 51–100 of 311; 3.21 native window closed; 3.22 preservation audit; 3.23 six-path scoped Prettier; 3.24 final gates below.
- Verification: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, affected four-file suite (119), `pnpm test` (1,575 frontend; 573 application-native plus runtime), desktop build `VITE_E2E=1 pnpm tauri build --debug --no-bundle`, and `git diff --check` passed. Logs `/tmp/opencode/bids-group3-{owned-format,format,lint,typecheck,focused,full,preservation,build,red}.log`; diff/fingerprint/native observations `/tmp/opencode/bids-group3-{owned.diff,review-fingerprint.json,native-observations.md}`. Screenshots `/tmp/opencode/native-gui-8EMark/screenshots/`; parent inspected narrow-window screenshot and verified all three group fingerprints plus scoped tracked changes. DICOM auto qualification/replay remains Group 2 executable coverage, not a claimed native live-run observation.
- Review triage: no blocking or optional findings
- Arbitration: not needed
- Sealed verification: not needed
- Review: round 1 clean PASS; reviewer audited gates and desktop evidence, zero writes. Parent verified unchanged feature fingerprints across review.

### Initial Integration Evidence (before approved backup follow-up)

- The first three implementation/review pairs passed independently without corrections or deferred gates. Their original report/trigger contracts remain required; Group 4 owns the additive user-approved backup repair and refreshes affected integration checks.
- Parent passed `pnpm build`, `pnpm check:e2e-bundle`, strict change validation, scoped planning-file formatting check, and `git diff --check`.
- Final audit compared the entire user baseline: unrelated tracked diff sections and captured untracked files unchanged; only two feature source files newly untracked. Final feature fingerprint `/tmp/opencode/bids-validation-final-fingerprint.json`.
- Application checks, test counts, desktop scope, and the DICOM live-replay verification limitation remain as recorded above. No commits, archive, or canonical-spec synchronization performed.

## 4. Repair owned backup ignore rules through explicit review

Envelope: user-approved follow-up in [reviewed ignore repair](specs/bids-validation/spec.md#requirement-existing-project-backups-have-an-explicit-reviewed-ignore-repair) and [deterministic ignore planning](specs/bids-project-mutation-preflight/spec.md). Own the shared planner, existing deterministic byte assertions, one native real-library repair regression, report repair entry point, and one existing interaction extension. No report filtering, silent repair, external fork changes, new IPC, or Processing repair rewrite. Preserve all prior source and user work outside this bounded addition.

- [x] 4.1 Deliver the existing diagnosis and minimal coverage retirement map.
- [x] 4.2 Extend the approved existing regressions within the minimal test budget.
- [x] 4.3 Observe focused behavioral RED for the owned-backup ignore omission.
- [x] 4.4 Add exact `project.easl.bak` to shared required ignore entries.
- [x] 4.5 Update existing deterministic byte expectations to the approved canonical order.
- [x] 4.6 Expose the narrowly gated BIDS report repair action.
- [x] 4.7 Display the existing preflight plan's root, operations, previews, warnings and conflicts.
- [x] 4.8 Guard repair work with current project lease and admitted task ownership.
- [x] 4.9 Commit only the explicitly confirmed current native plan.
- [x] 4.10 Rerun ordinary validation only after successful repair.
- [x] 4.11 Preserve cancel/error behavior without source changes or report suppression.
- [x] 4.12 Observe focused GREEN for the native repair and report interaction.
- [x] 4.13 Rebuild the native desktop with the approved repair UI.
- [x] 4.14 Observe a real confirmed repair on a disposable Oxford copy followed by raw CLI zero errors.
- [x] 4.15 Audit original dataset and unrelated source preservation.
- [x] 4.16 Format-write only Group 4 owned files.
- [x] 4.17 Pass `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, affected tests, and `pnpm test` on the candidate-final tree.

### Group 4 Evidence

- Status: complete
- Starting scope: accepted Groups 1–3 and user work; `/tmp/opencode/bids-backup-group4-baseline`, tracked patch SHA-256 `f2d78292bcd33884646c520e6b001fd0923a2c35b97dbf57b5ba6c83dd7a2518`. Own planner, its two existing test files, native BIDS command regression, validation panel and existing BIDS interaction.
- Implementer: `ses_de5125807ffei5oQWRP3OOsnRg` (Group 4 only; diagnosis/inventory and approved implementation)
- Reviewer: `ses_de20e74b8ffejRu7W5WVVcbMjW` (Group 4 only)
- Test retirement: Preserve all setup byte-preservation/idempotence/transaction behavior, native validation fidelity and unrelated findings, and existing report controls. Consolidate the repair regression in the existing native real-library check and existing BIDS interaction; no new suite/helper/fixture or scenario matrix.
- Test-budget disposition: actual 99 added regression lines (47 native, 52 frontend), zero new executions/helpers/fixtures/deletions. Mechanical exact-byte replacements preserved complete-ignore no-op inputs and newline/transaction invariants.
- Task evidence: 4.1 diagnosis RED twice on unchanged original Oxford and approved retirement map; 4.2 existing native real-library repair check plus existing BIDS interaction extension; 4.3 historical native behavioral RED after actual repair still reported backup, and UI RED missing action; 4.4 `plan_bidsignore` exact backup entry for shared modes; 4.5 existing planner/transaction byte expectations and complete-ignore input; 4.6 `BidsValidationPanel::canRepair` source/target/exact finding gate; 4.7 existing native plan root/ordered operations/previews/warnings/conflicts/temporary artifacts displayed; 4.8 `handleRepair` captured lease/generation/current source plus registered preflight/commit; 4.9 explicit current-plan confirmation through existing native command; 4.10 ordinary `runBidsValidation` after success; 4.11 cancellation preserves files, structured error displayed, no filtering; 4.12 focused GREEN; 4.13 rebuilt desktop; 4.14 real Oxford-copy review/cancel/confirm and raw CLI exit 0, zero errors/115 warnings; 4.15 original Oxford 18 files and ds007116 1,593 files unchanged plus scoped source audit; 4.16 six-path scoped Rust/Prettier formatting; 4.17 final checks below.
- Verification: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, targeted native regression, native setup tests (43), affected frontend suites (93), `pnpm test` (1,575 frontend; 573 application-native plus runtime), desktop build, and `git diff --check` passed. Exact task map/logs `/tmp/opencode/bids-group4/evidence.md`; diff/fingerprint `/tmp/opencode/bids-group4/{owned.diff,review-fingerprint.json}`. Native screenshot/proof under `/tmp/opencode/native-gui-Dp0Nlu/`; cancel changed no copied files, confirmed repair changed only `.bidsignore`, all remaining raw findings identical. Original datasets untouched; large optional ds007116 desktop copy skipped.
- Review triage: no blocking or optional findings
- Arbitration: not needed
- Sealed verification: not needed
- Review: round 1 clean PASS; reviewer audited all task/gate/desktop evidence, zero writes. Parent verified unchanged fingerprints across review and independently reran raw CLI on the repaired Oxford copy: exit 0, zero errors, 115 warnings.

### Current Integration Evidence

- Group 4's reviewed additive changes supersede the initial source fingerprint for its six owned paths; Groups 1–3 original report/trigger/authority invariants remain covered by the current passing full suite and bounded repair review.
- All 83 tracked tasks are complete. No report filtering, runtime validator changes, silent source migration, external-fork changes, new test executions, or original-dataset edits.
- Strict change validation and parent `git diff --check` pass; original source/fixture preservation and current checks are recorded under Group 4 above. No commits or archival performed.
