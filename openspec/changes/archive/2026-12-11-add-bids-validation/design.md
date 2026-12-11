## Context

See `proposal.md` for motivation and `specs/bids-validation/spec.md` for behavior.

- `bids/commands.rs::check_bids_dataset` detects usable ASL structure; `scan_bids_sidecars` builds acquisition groups. Neither is a standards-compliance report.
- `project/config.rs::ActiveProjectConfig` supplies native activation generation, accepted data source, and retained ownership. `import/status.rs::read_import_status_for_state` captures that identity before a blocking read.
- `src/lib/projectLifecycle.ts` provides project leases, work admission, and registered tasks; `resetProjectStores` already resets `importStore`.
- `BIDSReviewPanel.tsx` starts the initial metadata scan independently of confirmation and renders loading/error/empty states separately from group cards.
- `importStore.ts::bindImportRunSnapshot` accepts authoritative native snapshots and counts committed subjects independently of overall success. `importTerminalCoordinator.ts` reconciles live and activation-replayed terminal results before clearing their run IDs.
- Live snapshot subscriptions currently belong to `ImportExecution.tsx`. This change does not replace listener ownership or promise validation while the renderer is absent.
- The fork's local HEAD and advertised remote branch both equal `21e177f2e7de556401ddd9a510b8df3bb19d3bf7`. Its CLI calls the same public `validate_path` as library consumers; `tests/library.rs` compares their serialized reports.
- Existing tracked changes and untracked documentation are user work. Capture the starting diff before each implementation dispatch and preserve it.

## Goals / Non-Goals

**Goals**

- One active-project native validation boundary and one transient frontend report path for both import arms.
- Automatic checks at the two established import points, plus independent manual reruns.
- Keep dataset findings distinct from operation errors and from ExploreASL readiness.

**Non-goals**

- Replace acquisition metadata validation, grouping, `studyPar.json`, native import verification, or processing gates.
- Package a CLI, add a fallback executable, modify the external fork, or fetch schemas at application runtime.
- Add report persistence, watchers, auto-repair, validation before project setup, or validation at processing launch.
- Add datatype selection, subject filtering, derivative recursion, progress percentages, a scheduler, or new cancellation/process infrastructure.

## Decisions

### 1. Exact-pinned Rust library on a blocking worker

Add the Git dependency with full `rev = "21e177f2e7de556401ddd9a510b8df3bb19d3bf7"` and update Cargo's lockfile normally. Do not use the developer's absolute checkout path or a floating branch.

Call `validate_path(root, &ValidationOptions::default())` inside `tauri::async_runtime::spawn_blocking`. Defaults retain warnings and NIfTI checks, respect `.bidsignore` and built-in exclusions, and disable derivative recursion and datatype restrictions.

Alternatives considered:

1. **Bundled CLI:** unnecessary binary packaging, output capture, process settlement, and cross-platform artifact management now that this fork exposes directory validation.
2. **Direct use of upstream core primitives:** duplicates filesystem discovery and metadata context assembly already exposed by this fork.

Neither alternative remains as a fallback.

### 2. Active native identity determines the root

Expose a single `validate_bids_dataset(generation)` command, with the native activation generation as the expected project identity. Under the existing short-lived configuration/transition synchronization, capture accepted data source and retained project ownership; reject stale generations and inadmissible starts.

Validate BIDS-direct at the retained root; validate DICOM at its real `rawdata/` directory after checking that this selected root is an existing directory under the active project. Do not allow a substituted `rawdata` symlink to select a foreign dataset. Verify the retained root identity before expensive reads. Do not hold the project transition/configuration lock throughout the scan or call mutation-only `ensure_import_released`, which rejects legitimate unacknowledged terminal results.

Use the existing import/processing state to decline starts during scientific mutation or unresolved external-stop confirmation, with the same reason projected into the UI. This is an admission check, not a new filesystem snapshot/lock guarantee; the external validator follows its existing content/symlink policies inside the dataset.

Alternatives considered:

1. **Renderer-supplied root:** permits stale activation and source-kind mistakes, including staging or the original DICOM folder.
2. **Long-held transition lock:** unnecessarily serializes unrelated project operations behind an uncancellable scan.

### 3. Small owned IPC types preserve the validator's message catalog

Upstream types are serializable but lack Specta types. Declare GUI-owned report/issue DTOs deriving `Serialize`, `Deserialize`, and `specta::Type`. Mirror `issues.issues` and `issues.codeMessages`, allowing absent location and optional subcode, message, rule, affected paths, and line number.

Convert with `serde_json::to_value` followed by `serde_json::from_value` into the owned DTO. This is in-memory structured conversion, not stdout or JSON-string parsing. It preserves `IssueList`'s custom catalog serialization instead of copying its private lookup logic. Keep the catalog even when a particular issue has no contextual `issueMessage`; display the code if no explanation exists.

Add project-relative dataset target (`"."` or `"rawdata"`), counts, and validator identity. Read schema/BIDS versions from `schema::bundled_schema_context()`. Maintain the fork revision and package version alongside the dependency pin; do not use the GUI's `CARGO_PKG_VERSION` as the dependency version. No recursive report DTO is necessary while recursion is disabled.

Route call/conversion failures through existing structured `CommandError` handling and native logging. `Ok(report)` containing errors is not `CommandError`. Never truncate the report to keep it below an IPC limit or convert an error into an empty list.

Alternatives considered:

1. **Handwritten JS `invoke` shape:** bypasses the shared generated command contract.
2. **Manually reconstruct code messages:** duplicates a private upstream catalog and loses schema-generated explanations.

### 4. One transient validation slice, with existing project-task admission

Extend `importStore` with status (`idle`, `running`, `complete`, `error`), report/error, latest-request identity, and the last automatic import run observed for this activation. Share one validation action between automatic and manual requests.

The action captures a current lease and native activation generation, checks project work admission, and registers a thunk before invoking the generated command. Check the lease and latest request for both success and failure; reset on project reset. Invalidate the current report/request when a new DICOM import is reserved so its old result cannot overwrite post-import state. Prevent duplicate in-flight calls and automatically retrigger only for a new qualifying import identity.

Registered work uses the existing project close/drain policy; do not add another lifecycle registry. A project transition can consequently wait for an admitted library call. Do not add a frontend timeout or claim that discarding results cancels the blocking scan.

Alternatives considered:

1. **Component-local reports:** duplicate state, lose run deduplication on remount, and cannot share terminal-replay handling.
2. **Persistent reports or a native validation-job subsystem:** adds a new durable lifecycle without a product need.

### 5. Two triggers, one report

**BIDS-direct:** start validation alongside `startBidsScan`, not after scan success. Explicit scan retry and confirmed re-scan request validation again. Place the report outside `renderContent()` so failed/empty metadata results do not hide it. Confirmed-summary manual validation does not enter re-scan mode or discard label edits.

**DICOM:** capture accepted terminal committed-output evidence before reconciliation clears the run ID. Extend the existing `importTerminalCoordinator` path so a successful terminal reconciliation requests validation independently of the reconciliation error path. Deduplicate by activation/run identity; terminal `"failed"` with committed subjects qualifies, while confirmation-required and zero-commit results do not. Preserve qualifying evidence if reconciliation must be retried, and invalidate it when a new import starts.

Live completion uses the existing snapshot/coordinator path; activation replay uses the same path. On returning to Import, its existing snapshot attachment catches a result that settled while the page was absent. Validation is not promised while no renderer observes that result. Do not add an execution-page-only “completed” effect, process-output parser trigger, second listener owner, or native post-finalization job.

Mount one shared `BidsValidationPanel` in BIDS Review and the DICOM import summary. Expose idle/running/error/completed states; a separate manual action uses the store action without re-running metadata scanning or conversion. Include the beta/advisory note, schema identity, counts, and plain-text messages with codes/paths. Use existing Mantine controls and bounded page rendering (default 50 findings per page), rather than mounting every issue. Do not treat leading-slash BIDS locations as absolute host paths or make them executable/openable filesystem authority.

Alternatives considered:

1. **Automatic validation inside native import finalization:** couples advisory work to durable scientific completion and needs a second native result lifecycle.
2. **Move subscriptions to project lifetime:** broadens execution-listener ownership for a feature that can use existing replay/reattachment.

### 6. Sequential implementation groups with independent pairs

1. Native dependency, active-project boundary, report conversion, bindings.
2. Shared transient state, automatic/manual action and trigger wiring in both import arms.
3. Shared report UI, integration mounting, documentation and desktop verification.

Each group starts in a fresh implementer session, followed by its own fresh read-only reviewer. Groups run sequentially because store/binding/UI seams overlap; checks and ownership are not deferred into an unapproved shared gate. Group 2 can expose its action and triggers before Group 3 mounts report views.

### 7. Approved follow-up: repair the ignore file, not the report

Dataset verification reproduced `NOT_INCLUDED` for `/project.easl.bak`: normal project saving creates this exact backup, while `project/setup/planning.rs::plan_bidsignore` omits it. Add the literal `project.easl.bak` immediately after `project.easl` in each shared mode's required entries. Preserve all existing byte/newline rules and append behavior; do not wildcard other filenames.

For existing BIDS-direct projects, offer a "Review ignore-file repair" action when the report contains that precise finding at dataset target `"."`. Reuse `preflightBidsSetupRepair` and `commitBidsProjectMutations` and their current transactional authority. The review must disclose the root, all operations and text previews, warnings and conflicts; cancelling writes nothing. Only a confirmed current plan changes `.bidsignore`; successful commit requests ordinary validation again. Retain captured lease/admission guards and register admitted mutation work with the existing lifecycle. Do not introduce new IPC, a second repair engine, a dependency change, or automatic source migration.

The existing Processing repair entry remains intact; this is another entry into the same native flow, not a processing-admission change. DICOM `rawdata` support-file lookalikes are not GUI-owned project backups and do not receive this affordance. Unknown-file findings remain untouched.

Rejected alternatives: filtering the error in the GUI would hide a real CLI result; requiring an external fork ignore API adds dependency work without making unchanged external datasets conformant. A fourth independent implementation/review group covers this user-approved fix, with compact extensions to existing tests and external CLI verification on disposable dataset copies. Original datasets remain unchanged.

## Risks / Trade-offs

- **Fork beta has incomplete official parity and can skip some unreadable entries** → Show advisory/beta wording and "No issues reported", not certification or guaranteed complete coverage. Preserve reported read failures.
- **No cancellation/deadline API** → Use a blocking worker, deduplicate calls, retain existing project-task ownership, and disclose that transitions can wait. Do not pretend aborting a waiter cancels work.
- **Unbounded file lists, JSON input size, and issue count upstream** → Avoid parallel duplicate scans and bound displayed rows without dropping report data; measure the existing local ASL datasets. Larger untrusted-input hardening belongs upstream or needs explicit scope approval.
- **Default symlink/content behavior is not a dataset sandbox** → Validate active-root authority and DICOM target selection, retain upstream traversal semantics, and do not claim recursive read confinement.
- **Concurrent external filesystem changes** → Describe reports as results of an explicit check, not continuously current evidence; provide manual rerun and invalidate reports on new DICOM import.
- **Partial success mistaken for no import** → Use committed outcomes from accepted native terminal evidence, not the overall lifecycle label.
- **Report error damages terminal reconciliation** → Launch advisory work outside the authoritative save/ack error path; failures change validation state only.
- **Code-level message loss** → Convert the upstream serializable report envelope rather than using `issueMessage` alone.
- **New dependency compilation or user-tree quality failures** → Require all mandatory gates per group; stop for triage instead of changing the fork or unrelated files.

## Single Authority & Retirement Plan

The pinned Rust validator is the sole BIDS-compliance engine. Native active project configuration selects the root. The shared validation store action owns transient result admission; the existing terminal coordinator owns DICOM completion observation. Native import finalization remains the sole authority for committed output, and current phase/confirmation logic remains unchanged.

### Retirement Matrix

| Superseded Component / Symbol | Replacement               | Deletion Group | Zero-Caller Verification Method                                                         |
| :---------------------------- | :------------------------ | :------------- | :-------------------------------------------------------------------------------------- |
| None                          | Additive advisory feature | Not applicable | Audit one generated native validation command; no CLI fallback or duplicate rule engine |

## Behavioral Test Migration

No test deletion or broad rewrites are planned. Before edits, each implementer must inventory equivalent coverage and classify Preserve/Migrate/Delete/Consolidate by surviving invariant. Prefer bounded extensions, not one new case per spec scenario.

| Existing coverage                               | Surviving invariant                                   | Action                                                     | Feature boundary          |
| :---------------------------------------------- | :---------------------------------------------------- | :--------------------------------------------------------- | :------------------------ |
| Native BIDS command and project ownership tests | Source discovery and current-root identity            | Preserve; consolidate missing validation boundary coverage | Native root/report/error  |
| `bindings_test.rs`                              | Single command registration/generation authority      | Preserve                                                   | Generated report contract |
| `importStore.test.ts`                           | Latest-request/reset/project admission guards         | Preserve; extend only uncovered validation cases           | Transient state           |
| `importTerminalCoordinator.test.ts`             | Native save/ack and stale-run protection              | Preserve; consolidate committed-output trigger checks      | Automatic DICOM path      |
| `BIDSReviewPanel.test.tsx`                      | Loading/error/empty/confirmed and label-edit behavior | Preserve; extend visibility/manual checks                  | Shared panel placement    |
| `ImportExecution.test.tsx`                      | Native import outcomes and summary/navigation         | Preserve; extend report mounting                           | Shared DICOM presentation |
| Fork's library/parity tests                     | Validator algorithm and CLI-equivalent findings       | Reuse dependency evidence; do not copy the test suite      | Real library smoke check  |

No test-budget exception is pre-approved. The parent must approve more than three added behavioral cases or 150 added test lines per group, new fixture/helper abstractions, or whole-file deletion before edits.

## Migration Plan

No project migration. Build the exact dependency revision, regenerate bindings explicitly, and run the existing format/lint/type/full-test gates per group. Exercise BIDS-direct and DICOM report paths in the rebuilt desktop using disposable dataset copies, including findings and manual rerun; record the backend result used to justify DICOM auto-trigger behavior rather than claiming a terminal log message proves it.

Rollback removes the additive integration and dependency in a scoped follow-up; no scientific dataset or saved project fields need conversion.
