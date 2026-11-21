## ADDED Requirements

### Requirement: Accepted switch readiness

After flushing pending edits and before saving or submitting a fresh processing request, the store SHALL reject missing accepted scalar switch choices with guidance to review and confirm Parameters. It SHALL assemble only accepted configuration, preserving false and numeric zero without serializer backfill. Individual edits SHALL NOT accept unrelated missing choices. Historical native replay and recovery SHALL remain compatible with sparse requests.

#### Scenario: Sparse accepted parameters block submission

- **WHEN** Start is requested while any scoped switch lacks an accepted value
- **THEN** the store SHALL report Parameters confirmation guidance without reserving or launching a run
