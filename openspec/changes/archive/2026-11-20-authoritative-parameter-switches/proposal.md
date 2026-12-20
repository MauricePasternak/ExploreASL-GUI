## Why

Several parameter switches display On or Off while their unset values are omitted from the processing request. ExploreASL can then choose behavior different from the displayed choice. Users require authoritative two-state controls without a third pipeline-default option.

## What Changes

- **BREAKING behavior:** new projects store explicit values for scalar binary processing controls. Processing emits those values, including false and numeric zero; GUI choices no longer inherit engine defaults for these controls.
- Initialize PVC Off. Keep other scalar binary controls at their current displayed initial choices, without claiming these are scientifically preferable or universal engine defaults.
- Share native-owned switch defaults with the frontend through existing generated bindings. Keep numeric, text, enum, kernel, atlas and tuple-checkbox fields optional.
- Keep existing sparse schema-2 projects readable and unchanged on open. Require explicit confirmation of displayed switch values before their next processing submission when values are missing; retain every already explicit value.
- Update affected canonical specifications, help, summaries and existing tests. Add no new tests, test cases, table rows, fixtures, helpers or dependencies.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `data-par-editor`: authoritative scalar binary values, explicit confirmation of missing choices, and processing-time enforcement replace display-only binary fallbacks.
- `project-store`: new-project switch initialization uses the native configuration authority; opening existing sparse configurations remains read-only.
- `processing-backend`: fresh admission rejects unaccepted or mismatching switch choices without restricting historical-record replay.
- `processing-store`: fresh processing submission requires accepted switch choices.
- `processing-dashboard`: processing readiness explains missing switch confirmation.

## Impact

Native project defaults and processing admission; generated client defaults; parameter display, acceptance, help and assembly; existing parameter, persistence, bindings and processing tests. No new IPC command, persisted schema version, execution backend, migration subsystem or scientific algorithm.

## Superseded Systems & Retirement

Retire independent display-only defaults for the scoped scalar controls. Their replacement is one native-owned default set plus explicitly accepted project choices. Dual default authorities and serializer-only backfilling are forbidden. Retain existing optional assembly for non-binary values and hidden legacy skip fields.
