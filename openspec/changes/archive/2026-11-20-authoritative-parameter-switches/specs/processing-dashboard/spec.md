## MODIFIED Requirements

### Requirement: Pre-flight Validation

Before Start, renderer preflight SHALL determine readiness using the following hard blocks, soft warnings and informational display rules. The store SHALL separately validate request/profile inputs before reservation; these renderer readiness rules SHALL NOT be described as native admission guarantees.

**Hard blocks (cannot proceed):**

1. At least one SubjectSession selected (relaxed when the only selected module is Population — group-level module)
2. At least one module selected
3. Selected profile is valid (resolved from `executionProfiles`, checked in `profileValidationState`)
4. Worker count > 0 and ≤ available cores when the core count is known
5. If Population selected, worker count must be 1
6. If ASL is selected, no selected discovered SubjectSession has `hasASL: false`; one such entry SHALL block the entire run, including selected Structural work
7. Every scoped scalar switch has an accepted value; missing choices SHALL show actionable guidance to review and confirm proposed explicit choices in Parameters, without changing route access or filling defaults

**Soft warnings (can proceed):**

- Configured worker count exceeds the number of explicitly selected SubjectSessions; the immutable renderer request SHALL cap workers to that selection count when it is nonzero
- Non-Population lock entries have no matching discovered SubjectSession, as defined by Rawdata Sanity Check

Missing `derivatives/ExploreASL/dataPar.json` SHALL NOT by itself produce a renderer warning or imply ExploreASL default-parameter behavior; native preparation SHALL install the reserved configuration.

**Informational display:**

- The table SHALL mark modules "skipped" from discovered `hasASL`/`hasStructural` flags, not directory existence alone. Native expected targets SHALL omit unavailable per-subject modules, but the skipped ASL display SHALL NOT bypass the renderer's whole-run missing-ASL hard block.

#### Scenario: Missing valid profile

- **WHEN** no valid execution profiles exist or the selected profile is invalid
- **THEN** a hard block error SHALL be displayed directing the user to configure a valid profile in Settings

#### Scenario: Zero subjects selected

- **WHEN** no subjects are checked in the DataTable AND modules contain Structural or ASL
- **THEN** the Start button SHALL be disabled with message "Select at least one subject"

#### Scenario: Population-only run with no subjects selected

- **WHEN** modules is exactly `["population"]` AND no subjects are checked
- **THEN** empty subject selection SHALL NOT block Start, provided all other readiness and native ownership gates permit it (Population is group-level)

#### Scenario: Selected ASL-unavailable session blocks the whole run

- **WHEN** ASL is selected and any explicitly selected discovered SubjectSession has `hasASL: false`, including when Structural is also selected
- **THEN** renderer preflight SHALL disable Start and identify the sessions lacking ASL data, despite their skipped table display

#### Scenario: Missing dataPar.json alone does not warn

- **WHEN** `derivatives/ExploreASL/dataPar.json` doesn't exist
- **THEN** renderer preflight SHALL NOT show a missing-dataPar warning or block Start solely for that absence
