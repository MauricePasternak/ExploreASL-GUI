## Why

The GUI detects usable ASL data and prepares ExploreASL acquisition settings, but neither operation reports general BIDS compliance. The user's Rust validator fork now exposes directory validation as a library, allowing automatic and manual dataset checks without installing or supervising a separate executable.

## What Changes

- Add an exact-revision Cargo dependency on `MauricePasternak/bids-validator-rs`, initially `21e177f2e7de556401ddd9a510b8df3bb19d3bf7`.
- Add one read-only, background native validation command that derives the BIDS root from the active project's data source and returns generated, typed findings to the frontend.
- Validate the whole raw dataset automatically when a BIDS-direct project first enters BIDS Review, independently of ASL scanning, and after a DICOM import reaches a settled result with committed output.
- Provide the same report and manual rerun control in BIDS Review and the DICOM import summary. Report errors, warnings, file locations, and validator/schema identity.
- Keep validation advisory: neither findings nor validator failures change import completion, metadata assignments, phase eligibility, or processing admission.
- User-approved follow-up: include the exact `project.easl.bak` support filename in shared ignore planning and offer existing BIDS projects an explicit reviewed setup repair from the validation report. Never filter the finding or silently modify an ignore file during validation.
- No breaking project-format or workflow changes. Keep Linux, macOS, and Windows support unchanged.

## Capabilities

### New Capabilities

- `bids-validation`: Local whole-dataset validation, typed reports, automatic import triggers, manual reruns, and project-scoped transient result handling.

### Modified Capabilities

- `bids-project-mutation-preflight`: extend required ignore entries with the exact backup filename, preserving deterministic append/no-op/transaction behavior. Existing scan, confirmation, and import/processing authority remain unchanged.

## Impact

- Native: `src-tauri/Cargo.toml`, Cargo lockfile, `src-tauri/src/bids/`, command registration and generated bindings.
- Frontend: transient import/validation state, BIDS Review, DICOM import completion presentation, and one shared validation report component.
- Existing lifecycle and native ownership APIs determine active identity; no new persistent report, filesystem watcher, process supervisor, or project migration.
- Targeted native/store/UI coverage and the existing mandatory quality gates; native desktop verification of both report entry points.
- User documentation explaining automatic/manual checks and the difference between BIDS findings and ExploreASL readiness.

## Superseded Systems & Retirement

- **Superseded components / APIs**: None. Existing ASL metadata validation, grouping, staging verification, and ExploreASL completion checks remain in place.
- **Dual-path coexistence**: Forbidden for this new capability: automatic and manual checks in both import arms use one native library-backed implementation. Do not add a CLI fallback or a second BIDS rules engine.
- **Target deletion scope**: None; no existing production implementation is being replaced.
