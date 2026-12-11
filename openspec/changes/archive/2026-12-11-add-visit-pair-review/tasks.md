<!-- Main maintains current evidence, not an append-only log. Reconcile affected proofs/reviews on every update; reopen a whole group if a gate is lost. Keep historical RED/baseline observations separate from current results. -->

Follow the repository's [reviewed-groups workflow](../../schemas/spec-driven-reviewed-groups/README.md). Each group gets a fresh implementer and a different fresh read-only reviewer; never reuse either session for another group. The parent records task IDs against exact symbols, commands or observations and checks the group only after clean review. Before editing tests, deliver `coverage → surviving invariant → Preserve | Migrate | Delete | Consolidate → requirement`. Obtain parent approval before exceeding three new behavioral cases or 150 added test lines, adding a fixture/helper abstraction, or deleting a test file. Use RED–GREEN for new behavior and baseline-GREEN/change/GREEN for refactors; do not invent RED for already-covered behavior. No prototype, generated demo bundle, screenshot or unrelated worktree edits.

## 1. Resolve scientific evidence for exact runs

Envelope: [bilateral mean and acquisition evidence](specs/visit-pair-review/spec.md#requirement-bilateral-mean-gray-matter-headline), [mask protocol](specs/data-vis-nifti-viewer/spec.md). Own the read-only native query, its binding and mask URL; preserve chart cache and existing visit-QC semantics. Inspect `visualization/tests.rs`, `visualization/niivue_protocol_tests.rs`, `bids/tests/sidecar.rs`, QC and subject-inventory tests.

- [x] 1.1 Inventory native coverage for exact identities, table selection, inherited metadata and image delivery.
- [x] 1.2 Classify affected native coverage by surviving requirement.
- [x] 1.3 Extend the smallest approved native check for the uncovered exact-run read boundary.
- [x] 1.4 Observe the expected focused RED with `cargo test --manifest-path src-tauri/Cargo.toml <affected-test-filter>`.
- [x] 1.5 Resolve only recognized raw participant/run identities against acquired `SubjectInfo` targets.
- [x] 1.6 Separate the reusable scoped TSV read from the `load_qcbf_data` cache installation.
- [x] 1.7 Select the validated eligible mean-GM Total source or the sole eligible alternative.
- [x] 1.8 Extract an unambiguous finite `Total_GM_B` value per exact endpoint with its units/source.
- [x] 1.9 Read effective PLD, M0 type and software versions from the run's associated BIDS images.
- [x] 1.10 Mark conflicting or missing acquisition fields without selecting the first echo.
- [x] 1.11 Project keyed `MotionMean_mm` and `ASL_Coverage_Perc` before the existing visit aggregation.
- [x] 1.12 Expose these independent values, gaps and relative sources through one active-project evidence query.
- [x] 1.13 Add the run-specific, Population-confined `BrainMaskProcessing` protocol case.
- [x] 1.14 Regenerate bindings with `pnpm bindings:generate`.
- [x] 1.15 Observe focused native GREEN for the evidence query, existing visualization cache and mask resolver.
- [x] 1.16 Format-write only Group 1 files.
- [x] 1.17 Pass `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, affected native tests and `pnpm test` on the candidate-final tree.

### Group 1 Evidence

- Status: complete
- Starting scope: `407c2e379cd9dccf1d7874485a906d56f26925c8` plus pre-existing tracked diff (`git diff --binary HEAD` SHA-256 `2cc5f323d1ce32c53a266e1bccf90d167e396198b8c2be0a2b3f60b6bc649e73`) and untracked `docs/`. `git status --short` and `git diff --name-only` inspected; `git diff --check` clean. Preserve existing work, including in `visualization/stats.rs`, `visualization/tests.rs` and `src/generated/bindings.ts`. Owned scope: exact-run native evidence query, shared read-only TSV/metadata/QC/inventory projection, mask protocol, command registration/bindings and focused native coverage.
- Implementer: `ses_df554b362ffdUPC0U5FtR351DQ` (inventory and implementation)
- Reviewer: `ses_df5489143ffeQgisnUDJ78LXSb`
- Test retirement: Preserve `visualization/tests.rs` Stats discovery, parsing/cache, joins and confinement; `bids/tests/sidecar.rs` effective inheritance and raw value handling; `processing/tests/subjects.rs` acquired source membership and processing normalization; `qc_tests.rs::test_extract_subject_qc_outputs_multi_run` visit aggregates; `visualization/niivue_protocol_tests.rs` qCBF/rT1 routing and errors. Consolidate new query coverage in the existing visualization family and mask checks in existing protocol tests. No removals, migrations, or helper abstractions.
- Method: historical baseline GREEN for existing behavior; behavioral RED/GREEN for new evidence.
- Test-budget disposition: parent rejected the proposed 26 cases / 430 added lines as duplicative. Approved seven cases / 150 added lines; handoff reports seven cases / 149 added lines (111 in `visualization/tests.rs` and 38 in `visualization/niivue_protocol_tests.rs`). No additional fixtures, helpers, or retirements.
- Task evidence: 1.1–1.2 accepted inventory/retirement map; 1.3 `visualization/tests.rs::test_pair_evidence_reads_exact_runs_without_changing_cache`; 1.4 historical RED from `cargo test --manifest-path src-tauri/Cargo.toml test_pair_evidence_reads_exact_runs_without_changing_cache` (`None` vs expected `Some(54.0)`, not fixture/compile failure); 1.5 `pair_evidence.rs::{raw_run,run_evidence}`; 1.6 `stats.rs::{read_qcbf_data,load_qcbf_data_impl}`; 1.7–1.8 `pair_evidence.rs::{select_measurement,mean_value}`; 1.9–1.10 `bids/sidecar.rs::read_image_metadata` and `pair_evidence.rs::acquisition_field`; 1.11 `qc.rs::{run_qc_values,extract_run_qc_outputs}`; 1.12 `pair_evidence.rs::{read_pair_evidence_impl,read_pair_evidence}` registered in `bindings.rs::command_registry`; 1.13 `niivue_protocol.rs::resolve_niivue_request`; 1.14 `pnpm bindings:generate` and `src/generated/bindings.ts::commands.readPairEvidence`; 1.15–1.17 checks below. Baseline snapshot: `/tmp/opencode/visit-pair-g1.3BLWVnK7/`.
- Verification: historical baseline before feature writes: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` passed. Candidate checks: owned-file `rustfmt --edition 2024 --config skip_children=true` (nine Rust paths) and `pnpm exec prettier --write src/generated/bindings.ts`; `pnpm bindings:generate`; `cargo test --manifest-path src-tauri/Cargo.toml` separately with `visualization::`, `bids::sidecar::tests::`, `processing::tests::subjects::`, `qc::tests::` (33/24/9/6); `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (1,566 frontend; 571 app native plus workspace checks) passed. Parent `git diff --check` clean and compared tracked delta with captured baseline.
- Review triage: no blocking or optional findings.
- Arbitration: not needed
- Sealed verification: not needed
- Review: round 1 read-only clean PASS; unchanged tracked diff, new source hash and status fingerprint across review. Group 2's reviewer separately verified that its additive completion/freshness fields and reuse of the unique-visit/acquired-run predicate preserve Group 1 science, cache and mask behavior. Group 2's candidate visualization and global gates passed.

## 2. Persist reviewer judgments and capture exact completion evidence

Envelope: [pair persistence and staleness](specs/manifest-verdicts/spec.md), [reviewer removal](specs/multi-reviewer-registry/spec.md). Own the native record/edit, generated contract, shared write action and existing reviewer-removal confirmation. Inspect `project/tests/persistence.rs`, `manifest_tests.rs`, `projectStore.manifest.test.ts` and `ReviewerTabs.test.tsx`. Keep ordinary visit/run timestamps and resolutions.

- [x] 2.1 Inventory persistence, no-op, reviewer removal and exact completion reader coverage.
- [x] 2.2 Classify affected native and store tests by surviving requirement.
- [x] 2.3 Extend the smallest approved check for the missing unordered-pair persistence behavior.
- [x] 2.4 Observe the expected RED in the focused native/project-store check.
- [x] 2.5 Declare the sparse reviewer-indexed `pairReviews` collection in `ManifestConfig`.
- [x] 2.6 Define unordered equality for two structured endpoints while storing note-authored order.
- [x] 2.7 Validate persisted record shape, reviewer membership and per-reviewer unordered uniqueness without reading source files.
- [x] 2.8 Add an explicit reviewer-targeted pair edit to the existing native project edit contract.
- [x] 2.9 Reject new submissions with invalid choice, trimmed reason or noncurrent/cross-subject/same-visit targets.
- [x] 2.10 Capture each endpoint's Structural and exact ASL completion references using the existing native readers.
- [x] 2.11 Upsert the one pair record, retaining authored order for unchanged note text.
- [x] 2.12 Compare endpoint references individually to project current, stale or unverifiable status.
- [x] 2.13 Accept explicit reaffirmation with unchanged text only against the evidence reviewed.
- [x] 2.14 Clear only the removed reviewer's pair collection in `ProjectEdit::RemoveReviewer`.
- [x] 2.15 Include pair-only work in `ReviewerTabs`' existing permanent-loss confirmation.
- [x] 2.16 Regenerate the native edit/record bindings with `pnpm bindings:generate`.
- [x] 2.17 Route pair saves through the existing accepted-edit/autosave action in `projectStore`.
- [x] 2.18 Observe focused GREEN for native save/reopen and the affected reviewer/store tests.
- [x] 2.19 Format-write only Group 2 files.
- [x] 2.20 Pass `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, affected persistence/reviewer tests and `pnpm test` on the candidate-final tree.

### Group 2 Evidence

- Status: complete
- Starting scope: accepted Group 1 plus pre-existing user changes; `git status --short`, `git diff --name-only` and `git diff --check` audited. Exact pre-dispatch snapshot: `/tmp/opencode/visit-pair-g2.Ahtcyn0M/`. Owned scope: sparse pair persistence, native edit and exact completion references/freshness, accepted edit/autosave, reviewer removal confirmation, generated bindings and bounded tests. Preserve the read-only evidence query, project compatibility and ordinary ratings effects.
- Implementer: `ses_df5460a93ffeHgr4tG22Rqwzgc` (inventory and implementation)
- Reviewer: `ses_df53622b2ffegG76EAGfBhZSzM`
- Test retirement: Preserve `project/tests/persistence.rs` schema-v2 roundtrip, rejection and revision/no-op behavior; `manifest_tests.rs` ordinary verdict timestamps and `processing/tests/locks.rs` exact completion precedence; `projectPersistence.test.ts` autosave/retry and lifecycle invariants; existing Manifest drafts, readiness and export coverage. Consolidate new coverage in the existing native roundtrip, `projectStore.manifest.test.ts` and `ReviewerTabs.test.tsx`; no removals or new fixtures/helpers.
- Method: historical behavioral RED/GREEN on the existing roundtrip; existing invariants baseline GREEN.
- Test-budget disposition: approved three existing-test extensions, at most 150 added lines. Handoff reports 148 added lines (121 native roundtrip, 10 store action, 17 reviewer consent); no new fixtures/helpers, deletions or scenario matrices.
- Task evidence: 2.1–2.2 accepted inventory/retirement map; 2.3 `project/tests/persistence.rs::canonical_project_bytes_survive_create_open_save_and_reopen`; 2.4 historical RED `cargo test --manifest-path src-tauri/Cargo.toml canonical_project_bytes_survive_create_open_save_and_reopen` (native decoder rejected unsupported `pairReview`, not a compile failure); 2.5 `ManifestConfig::pair_reviews`; 2.6 `PairReview::matches`; 2.7 `validation.rs::validate_manifest`; 2.8 `ProjectEdit::PairReview`; 2.9 `pair_reviews.rs::{validate,upsert}`; 2.10 `pair_reviews.rs::completion` and existing exact readers; 2.11 `pair_reviews.rs::upsert`; 2.12 `PairReview::freshness` and `pair_evidence.rs::read_pair_evidence_impl`; 2.13 checked reaffirmation in `pair_reviews.rs::upsert`; 2.14 `config.rs::ProjectEdit::RemoveReviewer` match arm; 2.15 `ReviewerTabs.tsx::requestRemoval`; 2.16 generated `PairReview`, `RunCompletion` and edit contracts; 2.17 `projectStore.ts::savePairReview`; 2.18–2.20 verification below.
- Verification: implementer passed scoped `rustfmt --edition 2024 --config skip_children=true` and explicit-path Prettier, `pnpm bindings:generate`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (1,567 frontend; 571 app native plus workspace checks); `cargo test --manifest-path src-tauri/Cargo.toml` separately with `project::tests::persistence::`, `manifest_tests::`, `processing::tests::locks::`, `visualization::`, `processing::tests::subjects::` (11/7/9/33/9); `pnpm test:frontend src/stores/projectStore.manifest.test.ts src/components/manifest/ReviewerTabs.test.tsx src/lib/projectPersistence.test.ts` (18 tests). Parent `git diff --check` clean; compared Group 1 overlap against saved baseline.
- Review triage: no blocking or optional findings.
- Arbitration: not needed
- Sealed verification: not needed
- Review: round 1 read-only clean PASS; unchanged tracked diff, new source hashes and status fingerprint across review. Authorized Group 1 overlap also verified.

## 3. Open the shared evidence dialog from either screen

Envelope: [chart entry](specs/data-vis-scan-comparison/spec.md), [QC row entry](specs/manifest-qc-selection/spec.md), [selectors, measurement and evidence](specs/visit-pair-review/spec.md). Own the common dialog and its two source panes; no duplicate page or state writer. Inspect `NiftiViewer.test.tsx`, `visualizationFlow.test.tsx`, `QcSelectionTable.test.tsx` and `ManifestPage.drafts.test.tsx`.

- [x] 3.1 Inventory interaction coverage for selection, pin, row scope, focus and cache lifetime.
- [x] 3.2 Classify the affected interaction tests against the surviving chart and work-list invariants.
- [x] 3.3 Extend the smallest approved interaction check for launching an exact pair.
- [x] 3.4 Observe the expected RED with `pnpm test:frontend <affected-test-file>`.
- [x] 3.5 Define the shared dialog entry with origin, exact launch endpoints and optional fixed reviewer.
- [x] 3.6 Place the chart launcher beside Pin/Unpin with the specified valid-pin and no-pin behavior.
- [x] 3.7 Place the QC launcher on inventoried visit/run rows with the scoped reviewer.
- [x] 3.8 Limit choices to different visits of the same subject in the current inventory.
- [x] 3.9 Apply the sole-run versus explicit multi-run prefill rule on each visit change.
- [x] 3.10 Render labeled source panes or placeholders for their exact runs.
- [x] 3.11 Isolate the dialog's shared source window from the chart's cached volume.
- [x] 3.12 Guard evidence results by active project and selected endpoints.
- [x] 3.13 Render the bilateral GM values and signed change, including zero-reference/missing-value cases.
- [x] 3.14 Render the five evidence rows with scalar PLD wording or intact multi-delay schedules.
- [x] 3.15 Filter the evidence rows to differences and gaps on request.
- [x] 3.16 Expose the exact identities and measurement sources in the disclosure.
- [x] 3.17 Restore focus to the launcher on Back, Close and Escape without changing the caller's state.
- [x] 3.18 Apply the responsive pane layout to the shared, keyboard-accessible dialog.
- [x] 3.19 Observe focused GREEN for both entry paths and the independent non-spatial evidence.
- [x] 3.20 Format-write only Group 3 files.
- [x] 3.21 Pass `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, affected chart/Manifest tests and `pnpm test` on the candidate-final tree.

### Group 3 Evidence

- Status: complete
- Starting scope: accepted Groups 1–2 plus pre-existing user changes; status/diff checked. Exact pre-dispatch snapshot: `/tmp/opencode/visit-pair-g3.i2JNOXUH/`. Own both launch paths, shared evidence dialog/selectors and dialog-local source viewer behavior, and minimal focused tests. No subtraction or review editor/list yet.
- Implementer: `ses_df5331923ffeABt1bajNTo3xM1` (inventory and implementation)
- Reviewer: `ses_df52704ffffe7e9czqm1kXai33`
- Test retirement: Preserve `NiftiViewer.test.tsx` scaling/windowing, independent error and lifecycle coverage; `visualizationFlow.test.tsx` data/cache isolation; `ManifestPage.drafts.test.tsx` existing draft guards. Consolidate chart launch and viewer-cache coverage in `VisualizeStep.test.tsx` and exact QC launch with scoped reviewer in `QcSelectionTable.test.tsx`. No retirements.
- Method: historical baseline GREEN for existing behavior; historical behavioral RED followed by focused GREEN for both launchers.
- Test-budget disposition: approved three existing-test extensions, at most 150 added lines. Handoff reports 147 added lines (69 chart launch, 31 cache isolation, 47 QC launch); no new fixtures/helpers or test retirements.
- Task evidence: 3.1–3.2 accepted inventory/retirement map; 3.3 `VisualizeStep.test.tsx` Find-a-scan flow; 3.4 historical `pnpm test:frontend src/components/visualization/VisualizeStep.test.tsx` RED (missing accessible launcher); 3.5 `VisitPairReviewDialog.tsx::PairReviewEntry`; 3.6 `ScanComparisonPanel.tsx` pin-control launcher; 3.7 `QcSelectionTable.tsx` scoped row launcher; 3.8 `visitPairReview.ts::{acquiredRuns,acquiredVisits,resolvePairScan}` and dialog `selectors`; 3.9 `selectVisit`; 3.10 `sourcePane`; 3.11 `NiftiViewer.tsx::cacheSelectedVolume` and dialog `onReady`/`onWindowChange`; 3.12 generation/endpoint key and evidence effect lease/cleanup; 3.13 `finiteValue`, signed headline and percentage; 3.14 `fieldText`, acquisition rows and scalar PLD wording; 3.15 differences filter and empty state; 3.16 disclosure; 3.17 Mantine `Modal`, `onClose`, launcher focus and caller-state assertions; 3.18 `VisitPairReviewDialog.css` grid/reflow and labeled dialog; 3.19–3.21 verification below.
- Verification: historical baseline and candidate GREEN `pnpm test:frontend src/components/visualization/NiftiViewer.test.tsx src/components/visualization/VisualizeStep.test.tsx src/integration/visualizationFlow.test.tsx src/components/manifest/QcSelectionTable.test.tsx src/pages/ManifestPage.drafts.test.tsx` (5 files / 48 tests); owned eight-path Prettier; `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (1,567 frontend; 571 app native plus workspace checks), and `git diff --check` passed. Parent confirmed approved scope and unchanged native files.
- Review triage: Group 5 native Shift+Tab escaped to underlying QC pagination because WebKit reported `key: "Unidentified"`, `code: "Tab"`. Shared dialog now uses its own Mantine portal and a reversible native background `inert` boundary. Rebuilt desktop forward/reverse wraps and all three focus returns passed; no remaining finding.
- Arbitration: not needed
- Sealed verification: not needed
- Review: round 1 read-only clean PASS on the Group 3 candidate; Group 4 preserved source/evidence and cache isolation. Group 3's same reviewer gave read-only overlap PASS for 3.17–3.18 on the corrected Group 5 candidate; source/status fingerprints unchanged and refreshed automated/native checks pass.

## 4. Show the linked ΔCBF map on paired coverage

Envelope: [signed voxel contract](specs/visit-pair-review/spec.md#requirement-optional-linked-signed-difference-in-population-space). Own the numerical operation and transient third pane. The existing viewer tests and [prototype arithmetic check](../../../notes/prototypes/pair-review/check-delta.mjs) are coverage references, not production imports. Keep the inline chart at two canvases.

- [x] 4.1 Inventory scaled-voxel, mask/grid, world-navigation and viewer teardown coverage.
- [x] 4.2 Classify existing numerical and viewer assertions by surviving invariant.
- [x] 4.3 Add the smallest approved numerical check distinguishing uncovered zero from measured zero.
- [x] 4.4 Observe expected RED for the paired-mask numerical check.
- [x] 4.5 Reject incompatible 3D input lengths, dimensions, units or world transforms.
- [x] 4.6 Compute the signed float difference over the intersection of finite inputs and both positive run masks.
- [x] 4.7 Report unavailable output when no valid paired voxels exist.
- [x] 4.8 Load run masks only when **Show ΔCBF map** is on for a complete pair.
- [x] 4.9 Render the fixed diverging ±20 legend independently of source calibration.
- [x] 4.10 Use aligned reference rT1 as optional visual context only.
- [x] 4.11 Display the unclipped voxel values, signed change or outside-coverage text at the crosshair.
- [x] 4.12 Link all healthy panes using their shared world-mm crosshair and 2D pan/zoom.
- [x] 4.13 Reverse the displayed subtraction on swap while retaining world location.
- [x] 4.14 Drop obsolete readouts, loads and viewer resources on disable, replacement, close or context loss.
- [x] 4.15 Observe focused GREEN for scaled arithmetic, masked coverage and viewer lifecycle.
- [x] 4.16 Format-write only Group 4 files.
- [x] 4.17 Pass `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, affected numerical/viewer tests and `pnpm test` on the candidate-final tree.

### Group 4 Evidence

- Status: complete
- Starting scope: accepted Groups 1–3 plus pre-existing user changes; status/diff checked. Exact snapshot `/tmp/opencode/visit-pair-g4.VEe6lchg/`. Own paired-mask arithmetic, optional linked delta pane, transient resources, and smallest numerical/viewer test changes; preserve inline chart/cache and reviewer state.
- Implementer: `ses_df5245a04ffeSSb9zjE1Pnzhwn` (inventory and implementation)
- Reviewer: `ses_df512b281ffeF64KIpNt1x08bL` (both rounds)
- Test retirement: Preserve `NiftiViewer.test.tsx` scaling, structural contrast and stale-load coverage; `VisualizeStep.test.tsx` world-navigation, window and chart-cache coverage; `visualizationFlow.test.tsx` stale project isolation; and native exact-mask protocol tests. Consolidate new numerical and third-pane coverage in existing viewer suites. No removals.
- Method: historical behavioral RED/GREEN for the paired-mask vector and accepted lifecycle corrections.
- Test-budget disposition: 149 added lines across existing `NiftiViewer.test.tsx` (61) and `VisualizeStep.test.tsx` (88) after bounded corrections within existing bodies. No new fixtures/helpers, retired assertions, or extra test bodies.
- Task evidence: 4.1–4.2 accepted inventory/retirement map; 4.3 `NiftiViewer.test.tsx` calibrated paired-coverage test; 4.4 historical `pnpm test:frontend src/components/visualization/NiftiViewer.test.tsx` RED (zero-filled result versus calibrated signed/invalid samples); 4.5 `visitPairDelta.ts::samePairGrid`; 4.6–4.7 `visitPairDelta.ts::visitPairDelta`; 4.8 dialog mask-load effect gates; 4.9 dialog fixed legend and RGBA display cap; 4.10 dialog aligned reference anatomy effect; 4.11 `readout` and real calibrated sampling; 4.12 `VisitPairReviewDialog.tsx` navigation capture/links and `NiftiViewer.tsx` world-space slices; 4.13 dialog swap/link restoration and `VisualizeStep.test.tsx`; 4.14 guarded effects, `disconnect` and viewer cleanup, with transient-pane test assertions; 4.15–4.17 verification below.
- Correction evidence (4.14): historical two-file RED recorded two premature context losses on StrictMode replay and a resurrected `delta-sample` after delayed rT1 completion. `NiftiViewer.tsx::release` now releases references/listeners but loses only detached canvas contexts, including obsolete attachment cleanup; the restored-difference update in `VisitPairReviewDialog.tsx` only updates the same live result. Existing StrictMode/disposal and delayed anatomy assertions GREEN (15 tests across two files).
- Verification: explicit-path Prettier on the six initial owned paths and four correction paths; `pnpm format:check`, `pnpm lint`, `pnpm typecheck`; `pnpm test:frontend src/components/visualization/NiftiViewer.test.tsx src/components/visualization/VisualizeStep.test.tsx src/integration/visualizationFlow.test.tsx src/components/manifest/QcSelectionTable.test.tsx src/pages/ManifestPage.drafts.test.tsx` (50 tests); `pnpm test` (1,569 frontend; 571 app native plus workspace checks); `git diff --check` passed on corrected candidate. Unchanged read-only numerical smoke on local `ds007116`: covered delta `+12.297218322753906`, one-sided alpha `0`, source buffers unchanged; not Group 5 desktop acceptance.
- Review triage: both round 1 blockers accepted and resolved by bounded fixes for replacement-safe canvas disposal and guarded anatomy publication. No remaining findings.
- Arbitration: not needed
- Sealed verification: not needed
- Review: round 2 read-only clean PASS, both accepted corrections verified; tracked diff, new source hashes and status fingerprint unchanged across re-review.

## 5. Record and reopen reviews in the integrated workflow

Envelope: [attribution and target selection](specs/visit-pair-review/spec.md#requirement-explicit-reviewer-and-separate-review-targets), [saved work list](specs/manifest-qc-selection/spec.md#requirement-saved-visit-comparisons-in-the-reviewers-work-list) and real-data acceptance in the [design](design.md#behavioral-test-migration). Own the review editor, list and final integration. Inspect existing Manifest draft, roster, CSV/preview and native E2E coverage; do not change existing export schemas or the prototype.

- [x] 5.1 Inventory existing reviewer isolation, draft handling, export gates and desktop walkthrough coverage.
- [x] 5.2 Classify existing workflow coverage against pair-only and normal run-rating effects.
- [x] 5.3 Extend the smallest approved interaction check for reviewer-scoped saving from either orientation.
- [x] 5.4 Observe the expected focused RED for the unsaved/unattributed decision path.
- [x] 5.5 Initialize a fixed Manifest reviewer, a sole Visualization reviewer, or a blank chart-local picker.
- [x] 5.6 Hide all reviewer-derived QC and decisions until the dialog has an eligible reviewer.
- [x] 5.7 Render the three pair choices and validated reason under the default **Visit pair** target.
- [x] 5.8 Retain the text's authored orientation when the view is swapped before saving.
- [x] 5.9 Submit pair changes only via **Save as {reviewer}** with the current explicit identity.
- [x] 5.10 Route Reference/Compared run targets through existing reviewer-specific run verdict/clear actions.
- [x] 5.11 Enforce existing Manifest write eligibility, No Info and pending run-draft protections.
- [x] 5.12 Scope draft/error/acknowledgement presentation to the originating project, reviewer and target.
- [x] 5.13 List the active reviewer's saved pairs once each in note-authored order.
- [x] 5.14 Reopen a saved entry with its exact identities, including a read-only explanation for an absent endpoint.
- [x] 5.15 Display known staleness or unavailable freshness independently of the pair choice.
- [x] 5.16 Expose explicit reaffirmation for a stale record without requiring a note rewrite.
- [x] 5.17 Observe focused GREEN for reviewer isolation, same-pair reversal and native rejected saves.
- [x] 5.18 Verify pair-only saves leave existing readiness, disagreement, agreement and ratings output unchanged.
- [x] 5.19 Exercise the rebuilt desktop flow from both entry points through save/reopen, including missing-map review.
- [x] 5.20 Verify keyboard focus and narrow-width layout against the prototype's interaction reference.
- [x] 5.21 Record a processed partial-FoV pair's version, relative mask/map sources and common grid for acceptance.
- [x] 5.22 Compare a covered voxel's signed readout with independently NIfTI-scaled source values.
- [x] 5.23 Verify an independently identified one-sided voxel has neither difference color nor a numeric reading.
- [x] 5.24 Audit production feature paths for zero prototype imports, demo storage keys or alternate review writers.
- [x] 5.25 Format-write only Group 5 files.
- [x] 5.26 Pass `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, affected workflow tests, rebuilt desktop E2E and `pnpm test` on the candidate-final tree.

### Group 5 Evidence

- Status: complete
- Starting scope: accepted Groups 1–4 plus pre-existing user changes; status/diff checked. Exact snapshot `/tmp/opencode/visit-pair-g5.ZflJcAn6/`. Own review editor, saved-list integration, bounded workflow checks and desktop real-data acceptance. No unrelated changes to exports, processing, prototype or study files.
- Implementer: `ses_df5090597ffeK4yC5Yo15A67JP` (inventory and implementation)
- Reviewer: `ses_df4dcf937ffefEVvIIXcwXrlAJ`
- Test retirement: preserve existing viewer/chart, scoped QC/drafts, roster, native roundtrip, shared edit/autosave, readiness/agreement/export, and desktop harness coverage. Consolidate local attribution/orientation/rejection in one existing `VisualizeStep.test.tsx` flow. No retirements.
- Method: historical behavioral RED/GREEN for local reviewer attribution; actual WebKit RED/GREEN for focus confinement; real processed-project manual acceptance.
- Test-budget disposition: one existing flow, 92 added lines across three behavioral boundaries; focus fix used actual native reproduction, zero more test lines. No new fixture, helper or committed E2E flow.
- Task evidence: 5.1–5.2 accepted inventory and retirement map; 5.3–5.4 `VisualizeStep.test.tsx` Find-a-scan flow and historical `pnpm test:frontend src/components/visualization/VisualizeStep.test.tsx` RED (`Record decision as` absent); 5.5–5.9 `VisitPairReviewEditor.tsx::{VisitPairReviewEditor,DecisionForm}` reviewer selection/hiding, pair target and authored-order save; 5.10–5.12 `DecisionForm::submit`, guards, current scope/lease responses and rejected-edit discard; 5.13 `QcSelectionTable.tsx::SavedVisitComparisons`; 5.14 `VisitPairReviewDialog.tsx` historical exact/missing path, native copy removal/restoration; 5.15 editor/list native freshness; 5.16 editor explicit reaffirmation and endpoint references with native rejection/refresh coverage; 5.17 focused and native GREEN; 5.18 actual separate reviewer pair saves left ordinary Manifest fields, ratings CSV/TSV bytes, completion, disagreements and κ unchanged; 5.19 rebuilt native chart and direct QC run launches, explicit missing-map save, reviewer isolation, run-only Fail/Neutral, saved-list reopen and actual application/project reopen; 5.20 historical Shift+Tab escape fixed by dedicated portal plus restored native `inert`, actual wide/narrow Tab and reverse traversal, Close/Back/Escape focus return, no horizontal overflow at widths 1000/768/390; 5.21–5.23 independent NIfTI/desktop observations below; 5.24 no prototype imports/demo keys/extra writer and production-bundle gate; 5.25–5.26 final checks below.
- Verification: scoped Prettier on five owned paths and shared dialog after correction; `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, focused 34 and broader affected 152 frontend tests, `cargo test --manifest-path src-tauri/Cargo.toml canonical_project_bytes_survive_create_open_save_and_reopen`, full `pnpm test` (1,569 frontend; 571 app-native plus workspace), `pnpm test:e2e:unit`, `pnpm typecheck:e2e`, rebuilt `xvfb-run -a dbus-run-session -- pnpm test:e2e` (3 tests), `pnpm build && pnpm check:e2e-bundle`, and `git diff --check` passed on corrected candidate. Final command log `sh_20b1e062d001iLtKc0rEjCnV4D.out`.
- Real data: local `test/ds007116` project records ExploreASL `2.0.0_BETA` for ASL and Population. `sub-19861_1/ASL_1` → `sub-19861_2/ASL_1` used exact `derivatives/ExploreASL/Population/{qCBF,BrainMaskProcessing}_sub-19861_{1,2}_ASL_1.nii.gz`. Independent NIfTI-1 decode: scalar `121 × 145 × 121` (one frame), mm, 1.5 mm LAS grid and sform rows `(-1.5,0,0,90)`, `(0,1.5,0,-126)`, `(0,0,1.5,-72)`. Covered IJK `(60,84,48)`, world `(0,0,0)`, masks `1 → 1`, scaled CBF `49.5010376 → 61.7982559`, expected `+12.2972183`; rebuilt desktop `49.5 → 61.8 · Δ +12.3`, swapped `−12.3` at same position. One-sided IJK `(56,87,30)`, world `(6,4.5,-27)`, masks `0 → 1`; desktop “Outside paired coverage” without numeric Δ and crosshair-hidden marked axial location grayscale `(220,220,220)` next to colored valid overlay. Screenshots/disposable copy `/tmp/opencode/native-gui-BNDbF5/`; original study untouched.
- Review triage: pre-review native keyboard blocker corrected narrowly and reproduced GREEN, with separate Group 3 overlap PASS. No independent-review blockers or optional findings.
- Arbitration: not needed
- Sealed verification: not needed
- Review: round 1 read-only clean PASS; reviewer audited implementation, bounded test delta, rebuilt-desktop acceptance and final command log. Tracked diff, new-file hashes and status fingerprint unchanged across review.
