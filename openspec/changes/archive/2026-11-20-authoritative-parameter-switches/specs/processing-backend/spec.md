## MODIFIED Requirements

### Requirement: Immutable durable processing request

Native reservation SHALL validate the active project and an immutable request containing selected work, execution profile, configuration, and participant-generation inputs. It SHALL assign a UUID, persist the request and expected target inventory, and reject empty effective work before destructive mutation. Repeating a request identity with identical canonical content SHALL return the same reservation identity; reuse with different content SHALL reject. Current-root admission metadata SHALL be validated separately and SHALL NOT become persistent request identity. Project-internal path fields SHALL compare portably; external execution/source paths SHALL remain request content. Launch SHALL use only the exact reserved request, not replacement renderer arguments.

For Structural and ASL, native reservation SHALL interpret an empty `selectedSubjectSessions` list as all discovered SubjectSessions, not as empty work. A nonempty list SHALL restrict inventory to those entries and SHALL reject entries absent from native discovery. Expected targets SHALL omit unavailable modules per SubjectSession; Population SHALL contribute one dataset-level target independently of subject selection. This native contract SHALL remain distinct from the renderer's empty-selection and missing-ASL hard blocks. Preparation SHALL rederive the effective targets and reject changed target inventory rather than silently alter the reserved set.

After existing exact-request replay lookup and before fresh reservation, processing filesystem mutation or worker launch, native admission SHALL require all 25 scalar switch choices in accepted configuration and correctly typed submitted values equal to those choices at their operative destinations, including `participants.correction` for metadata grouping correction. Missing accepted choices SHALL direct the user to review and confirm Parameters. Missing, wrong-typed or mismatching submitted values SHALL reject without backfilling. Historical sparse records, exact retries, recovery, digests and acknowledgements SHALL retain their existing compatibility; fresh completeness enforcement SHALL NOT be added to shared record validation.

#### Scenario: Native empty selection includes all discovered eligible work

- **WHEN** `reserve_processing_run` receives an otherwise valid Structural or ASL request with an empty selected-subject list and eligible native inventory
- **THEN** it SHALL reserve targets for all discovered SubjectSessions eligible for the selected modules, while preserving the empty list in the immutable request

#### Scenario: No effective native targets

- **WHEN** selected subject modules have no eligible targets and Population is not selected
- **THEN** native reservation SHALL reject before destructive preparation, including when the selected-subject list is empty

#### Scenario: Effective inventory changes after reservation

- **WHEN** preparation derives a target set different from the persisted expected targets
- **THEN** it SHALL fail before artifact installation and require a new reservation

#### Scenario: Lost reservation response

- **WHEN** the caller retries the same request after losing its response
- **THEN** native admission SHALL return the existing run without creating a second launch

#### Scenario: Changed launch request

- **WHEN** a caller supplies a stale run or reuses a request identity with changed content
- **THEN** admission SHALL reject before mutation or worker creation

#### Scenario: Delayed request replay after acknowledgement

- **WHEN** an acknowledged request is repeated after a different request becomes current
- **THEN** native admission SHALL return a compact historical replay envelope identifying the original reservation without replacing current execution
- **AND** changed content under the old request identity SHALL still reject
