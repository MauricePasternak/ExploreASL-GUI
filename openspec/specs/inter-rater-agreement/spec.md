# inter-rater-agreement Specification

## Purpose

Defines initial inter-rater agreement computation and display for multi-reviewer manifest workflows. Initial agreement is measured before resolution and quantified using Cohen's Kappa (2 reviewers) or Fleiss' Kappa (>2 reviewers) on categorical pass/fail verdict data. Results are displayed in the manifest Preview & Export step.

## Requirements

### Requirement: Preview-Owned Agreement Calculation

Manifest payload construction SHALL derive uncached agreement from eligible, completely rated original verdicts of registered reviewers, independently of resolutions and stale reviewer slices.

#### Scenario: Preview or export derives reviewer agreement

- **WHEN** the payload builder evaluates available subject-sessions and QC state
- **THEN** calculation ownership, eligibility, and excluded verdict sources SHALL follow these rules:

The manifest preview payload builder SHALL derive agreement from current registered reviewers' original verdicts, metadata-group assignments, available SubjectSessions, and QC eligibility. It SHALL use the statistical functions in `src/lib/interRaterAgreement.ts`, without a separate manifest-store calculation action or cached agreement result. Preview, Markdown and HTML SHALL consume the derived visit agreement payload.

Only available SubjectSessions rated by every registered reviewer SHALL contribute to overall and per-group statistics and disagreement counts. After successful QC loading, No Info SubjectSessions SHALL be excluded even if stored verdicts remain. A failed QC load SHALL NOT itself exclude SubjectSessions. Resolved verdicts and verdict slices belonging to unregistered reviewers SHALL NOT affect initial agreement.

#### Scenario: Agreement follows current eligible ratings

- **WHEN** registered reviewer verdicts or inventory/QC eligibility change
- **THEN** the preview payload SHALL derive updated agreement from eligible complete ratings without invoking a manifest-store agreement action

### Requirement: Cohen's Kappa Computation For Two Reviewers

Exactly two reviewers SHALL use Cohen's Kappa and the participant-level bootstrap interval specified below.

#### Scenario: Two reviewers have eligible pass/fail ratings

- **WHEN** agreement is computed for exactly two reviewers
- **THEN** contingency counts, formulas, degenerate cases, and return fields SHALL satisfy this algorithm:

When exactly 2 reviewers exist, the manifest preview payload builder SHALL compute Cohen's Kappa (κ) on the eligible pass/fail verdicts. The computation SHALL:

1. Construct a 2×2 contingency table from both reviewers' verdicts across all subjectSessions where both reviewers have a non-Neutral verdict.
2. Compute observed agreement (pₒ) as the proportion of subjectSessions where both reviewers agree on status.
3. Compute expected agreement (pₑ) as the sum of products of marginal proportions for each category (pass, fail).
4. Compute κ = (pₒ - pₑ) / (1 - pₑ) when the denominator is nonzero. When all included ratings use only one category, `pₑ = 1` and κ and its CI SHALL be `null` (agreement rate remains 1.0); this degenerate case is not assigned κ = 1.
5. For defined κ, apply the participant-level bootstrap, including for identical ratings using both categories (κ = 1).

The function signature SHALL be:

```typescript
function cohensKappa(
  verdicts1: Record<string, "pass" | "fail">,
  verdicts2: Record<string, "pass" | "fail">,
  participantByVisit: ReadonlyMap<string, string>,
): {
  kappa: number | null;
  ci95Lower: number | null;
  ci95Upper: number | null;
  n: number;
  agreementRate: number;
};
```

#### Scenario: Identical ratings with category variation yield κ = 1.0

- **WHEN** Reviewer A and Reviewer B agree on 50 subjectSessions from 25 participants, each with one Pass and one Fail
- **THEN** `cohensKappa` SHALL return `{ kappa: 1.0, ci95Lower: 1.0, ci95Upper: 1.0, n: 50, agreementRate: 1.0 }`

#### Scenario: Opposing all-pass and all-fail reviewers yield κ = 0

- **WHEN** Reviewer A marks all 10 subjectSessions as Pass and Reviewer B marks all 10 as Fail
- **THEN** `cohensKappa` SHALL return `kappa: 0`, `n: 10`, and `agreementRate: 0.0`

#### Scenario: All ratings in one category yield null κ

- **WHEN** both reviewers mark all included subjectSessions Pass (or both mark all Fail)
- **THEN** `cohensKappa` SHALL return `kappa: null`, `ci95Lower: null`, `ci95Upper: null`, and `agreementRate: 1.0`

#### Scenario: Fewer than two complete ratings yield null κ

- **WHEN** fewer than 2 subjectSessions have verdicts from both reviewers
- **THEN** `cohensKappa` SHALL return `kappa: null`, `ci95Lower: null`, and `ci95Upper: null`

#### Scenario: Partial agreement computes correctly

- **WHEN** Reviewer A has verdicts `[pass, pass, fail, fail, pass]` and Reviewer B has `[pass, fail, fail, fail, pass]` for 5 subjectSessions
- **THEN** `cohensKappa` SHALL return `n: 5`, `agreementRate: 0.8` (4/5 agree), and a `kappa` value between -1 and 1 reflecting chance-corrected agreement

#### Scenario: Category imbalance yields zero Kappa despite raw agreement

- **WHEN** Reviewer A marks all 6 subjectSessions from 6 participants Pass and Reviewer B marks 4 Pass and 2 Fail
- **THEN** initial agreement SHALL be `67% (4/6)`, expected agreement SHALL equal observed agreement, and Kappa SHALL be `0.00`
- **AND** the CI SHALL be unavailable because more than 50 bootstrap samples contain only Pass ratings

#### Scenario: Only matching subjectSessions included

- **WHEN** Reviewer A has verdicts for `["sub-01", "sub-02", "sub-03"]` and Reviewer B has verdicts for `["sub-01", "sub-02", "sub-04"]`
- **THEN** `cohensKappa` SHALL compute over the intersection `["sub-01", "sub-02"]` with `n: 2`

### Requirement: Fleiss' Kappa Computation For More Than Two Reviewers

More than two reviewers SHALL use the specified Fleiss' Kappa calculation on completely rated eligible subject-sessions, returning null Kappa and intervals for the documented insufficient or degenerate cases.

#### Scenario: Multiple reviewers contribute complete pass/fail ratings

- **WHEN** agreement is computed for more than two reviewers
- **THEN** eligibility, formulas, confidence intervals, and result shape SHALL satisfy this algorithm:

When more than 2 reviewers exist, the manifest preview payload builder SHALL compute Fleiss' Kappa (κ) on the eligible pass/fail verdicts. The computation SHALL:

1. For each subjectSession, count the number of reviewers assigning `"pass"` and `"fail"`.
2. Compute the proportion of agreeing pairs per subjectSession: Pᵢ = (1 / (k(k-1))) × Σⱼ(nᵢⱼ(nᵢⱼ - 1)), where k is the number of reviewers and nᵢⱼ is the count for category j.
3. Compute P̄ (mean Pᵢ across visits), P̄ₑ (sum of squared category proportions pooled across reviewers), and κ = (P̄ - P̄ₑ) / (1 - P̄ₑ). Initial agreement SHALL still measure unanimity.
4. For fewer than 2 complete subjectSessions or when all included ratings use one category, return null κ and null CI. For defined κ, apply the participant-level bootstrap, including for identical ratings using both categories (κ = 1).

The function signature SHALL be:

```typescript
function fleissKappa(
  verdictsByReviewer: Record<string, Record<string, "pass" | "fail">>,
  participantByVisit: ReadonlyMap<string, string>,
): {
  kappa: number | null;
  ci95Lower: number | null;
  ci95Upper: number | null;
  n: number;
  agreementRate: number;
};
```

Only subjectSessions where ALL reviewers have a verdict SHALL be included in the computation.

#### Scenario: Three reviewers with identical category-varying ratings

- **WHEN** 3 reviewers agree on 30 subjectSessions from 15 participants, each with one Pass and one Fail
- **THEN** `fleissKappa` SHALL return `{ kappa: 1.0, ci95Lower: 1.0, ci95Upper: 1.0, n: 30, agreementRate: 1.0 }`

#### Scenario: Single-category Fleiss ratings yield null κ

- **WHEN** every included reviewer rating is Pass (or every rating is Fail)
- **THEN** `fleissKappa` SHALL return `kappa: null`, `ci95Lower: null`, `ci95Upper: null`, and `agreementRate: 1.0`

#### Scenario: Three reviewers with partial disagreement

- **WHEN** 3 reviewers rate 20 subjectSessions and 5 subjectSessions have split verdicts (2 pass, 1 fail)
- **THEN** `fleissKappa` SHALL return `n: 20`, `agreementRate: 0.75` (15/20 unanimous), and a `kappa` value reflecting chance-corrected multi-rater agreement

#### Scenario: SubjectSessions with missing reviewers excluded

- **WHEN** 3 reviewers exist but Reviewer C has only rated 15 of 20 subjectSessions
- **THEN** `fleissKappa` SHALL compute over the 15 subjectSessions where all 3 reviewers have verdicts, with `n: 15`

### Requirement: Participant-Level Bootstrap Confidence Intervals

For both Kappa methods, the overall analysis and each group (including Ungrouped) SHALL independently estimate an approximate 95% percentile CI. Each analysis SHALL cluster only its eligible, completely rated visits by inventory `SubjectInfo.subject` with one optional leading `sub-` removed.

#### Scenario: The preview supplies participant identities

- **WHEN** the preview builder prepares an analysis
- **THEN** it SHALL supply normalized identities keyed by the original `subjectSession`
- **AND** it SHALL NOT parse the visit key to derive identity, include run ratings, or substitute resolved verdicts

#### Scenario: Bootstrap estimates determine the interval

- **WHEN** the point estimate is defined
- **THEN** resampling and interval availability SHALL follow these rules:

For defined κ with known identities and at least two distinct participants, the calculation SHALL:

1. Sort normalized participant IDs in UTF-16 code unit order and restart a local xorshift32 generator with seed `0x9e3779b9` for each analysis. Apply left 13, unsigned right 17 and left 5 XOR shifts in order, using the unsigned result divided by 2³² to select a uniform participant index.
2. Generate 2,000 samples. For P contributing participants, make P draws with replacement per sample. Each draw SHALL include all the selected participant's visits in this analysis, with all original reviewer votes. Repeated draws SHALL repeat their contributions; the number of visits may vary.
3. Recompute the observed agreement, marginal proportions, expected agreement and κ for each sample using the same method as the point estimate. Summing per-participant counts of visits, Pass votes and within-visit agreeing pairs is equivalent. Cohen's κ SHALL retain separate reviewer margins.
4. Exclude undefined or nonfinite sample estimates. Require at least 1,950 usable estimates, limiting exclusions to the size of one 2.5% tail. For each probability `p` in `0.025, 0.975`, linearly interpolate between adjacent sorted usable estimates at zero-based position `(usableCount − 1) × p`.

Missing or empty identity on any included visit, fewer than two contributing participants, or fewer than 1,950 usable estimates SHALL yield two null bounds while retaining the original point estimate, n and agreement rate. There SHALL be no analytic interval fallback or special interval for perfect agreement.

#### Scenario: A participant contributes visits across groups

- **WHEN** a participant has two eligible visits in Group A and one in Group B and is drawn twice
- **THEN** those draws SHALL contribute six visits in the overall analysis, four in a Group A analysis or two in a Group B analysis

#### Scenario: Visit count supports a point estimate only

- **WHEN** the only contributing participant has two visits, one unanimous Pass and one unanimous Fail
- **THEN** either method SHALL return κ = 1, n = 2, agreementRate = 1 and null CI bounds

#### Scenario: Unstable resampling despite perfect agreement

- **WHEN** two participants each contribute one visit, one unanimous Pass and one unanimous Fail
- **THEN** the single-category samples SHALL be excluded and fewer than 1,950 usable estimates SHALL leave κ = 1 with null bounds

#### Scenario: Reordering inputs preserves the interval

- **WHEN** the same ratings and participant identities are supplied in a different order
- **THEN** both bounds SHALL remain identical across calculations

### Requirement: Initial Agreement Rate Computation

The manifest preview payload builder SHALL compute an overall initial agreement rate as the proportion of eligible, completely rated subjectSessions where ALL reviewers agree on `status` (pass vs fail) before resolution. The initial agreement rate SHALL be a simple ratio: `agreementsCount / totalSubjectSessions`, expressed as a number between 0 and 1, or 0 when no subjectSessions qualify. The internal result property SHALL remain `agreementRate`.

#### Scenario: Initial agreement rate with mixed verdicts

- **WHEN** 50 subjectSessions exist and 43 have unanimous agreement across all reviewers
- **THEN** the initial agreement rate SHALL be `0.86` (43/50)

#### Scenario: Initial agreement rate with all unanimous

- **WHEN** all subjectSessions have unanimous agreement
- **THEN** the initial agreement rate SHALL be `1.0`

### Requirement: Per-Group Agreement Computation

The manifest preview payload builder SHALL compute agreement statistics (Kappa and initial agreement rate) per `MetadataGroup`. For each group, the computation SHALL use only eligible, completely rated subjectSessions assigned to that group. Groups with fewer than 2 subjectSessions rated by all reviewers SHALL report `kappa: null` (insufficient data) with initial agreement rate still computed.

#### Scenario: Per-group Kappa computed independently

- **WHEN** Group A has 30 subjectSessions and Group B has 20 subjectSessions, each with different agreement patterns
- **THEN** the per-group agreement results SHALL contain separate `kappa`, `agreementRate`, and `n` values for Group A and Group B, computed independently

#### Scenario: Small group reports null Kappa

- **WHEN** a MetadataGroup contains only 1 subjectSession rated by all reviewers
- **THEN** the per-group result for that group SHALL have `kappa: null` and `agreementRate` computed normally (either 0 or 1)

#### Scenario: Ungrouped subjects computed separately

- **WHEN** subjectSessions exist that are not assigned to any MetadataGroup
- **THEN** per-group agreement SHALL include an "Ungrouped" entry with agreement statistics computed across the ungrouped subjectSessions

### Requirement: Agreement Results Shape

Multi-reviewer payloads SHALL include overall and ordered per-group agreement plus original-disagreement counts; single-reviewer payloads SHALL omit agreement data.

#### Scenario: Agreement statistics are placed in the manifest payload

- **WHEN** the payload builder assembles reviewer agreement
- **THEN** result fields, group ordering, Ungrouped handling, and counting SHALL satisfy this shape:

In multi-reviewer mode, the preview payload builder SHALL populate `ManifestPayload.agreement` with the following TypeScript shape. Single-reviewer payloads SHALL omit agreement data.

```typescript
interface ManifestAgreement {
  numberOfReviewers: number;
  overall: {
    kappa: number | null;
    ci95Lower: number | null;
    ci95Upper: number | null;
    n: number;
    agreementRate: number;
  };
  numberOfDisagreements: number;
  perGroup: Array<{
    label: string;
    result: {
      kappa: number | null;
      ci95Lower: number | null;
      ci95Upper: number | null;
      n: number;
      agreementRate: number;
    };
  }>;
}
```

The `overall` field SHALL contain statistics computed across eligible subjectSessions rated by all registered reviewers. The `perGroup` array SHALL contain entries labeled by `MetadataGroup.label`, in metadata-group order, followed by `"Ungrouped"` only when available SubjectSessions have no assignment to a current metadata group. Such an Ungrouped entry SHALL remain present even if none of its SubjectSessions are eligible and completely rated. The `numberOfDisagreements` field SHALL count eligible, completely rated SubjectSessions with differing original reviewer statuses.

#### Scenario: Results shape populated correctly

- **WHEN** agreement is computed with 2 reviewers, 50 eligible, completely rated subjectSessions across 2 groups
- **THEN** the agreement payload SHALL have `numberOfReviewers: 2`, an `overall` field with nullable `kappa`, `ci95Lower`, and `ci95Upper`, `n: 50`, and `agreementRate`, plus a `perGroup` array with a labeled result for each group and a `numberOfDisagreements` count

#### Scenario: Results shape with null per-group Kappa

- **WHEN** a group has only 1 rated subjectSession
- **THEN** the `perGroup` entry for that group SHALL have a `result` with `kappa: null`, `ci95Lower: null`, `ci95Upper: null`, `n: 1`, and a numeric `agreementRate`

#### Scenario: No Ungrouped entry for fully assigned inventory

- **WHEN** every available SubjectSession is assigned to a current metadata group
- **THEN** the agreement payload SHALL omit the `"Ungrouped"` entry

### Requirement: Agreement Display In Manifest Preview

Multi-reviewer preview SHALL show overall and per-group initial agreement and Kappa with cautious interpretation guidance, consistently labeling rated units as subject-sessions rather than unique participants.

#### Scenario: Multi-reviewer preview displays agreement statistics

- **WHEN** the agreement panel and corresponding document exports are rendered
- **THEN** placement, statistics, guidance, and unit labels SHALL follow these rules:

When in multi-reviewer mode, the manifest Preview step SHALL display an "Inter-Rater Agreement" accordion panel between QC Summary and Pipeline Summary. The section SHALL render:

1. **Overall statistics table** with rows: Number of Reviewers, Overall Initial Agreement Rate formatted as `"N% (agreed/total)"`, Kappa (κ) with 95% CI in bracket notation (e.g., `"κ = 0.82 [0.71, 0.90]"`), Number of Subject-Sessions (n), Subject-Sessions Requiring Resolution (count of disagreements).
2. **Per-group statistics table** with one row per MetadataGroup, each showing: Group Label, n (subject-sessions), Initial Agreement Rate formatted as `"N% (agreed/total)"`, Kappa with CI (or "N/A" if `kappa` is `null`).
3. **Kappa guidance** beneath the summary: `Initial agreement is the percentage of unanimous visits. Kappa adjusts for chance agreement. The approximate 95% bootstrap CI resamples participants with their eligible visits. Use caution with few participants or rare verdicts.` The same guidance SHALL appear in Markdown and HTML exports but SHALL NOT appear in the ratings table.

Preview and Markdown/HTML exports SHALL label overall n, per-group n, and counts requiring resolution as subject-sessions (participant visits: GUI/BIDS Sessions, ExploreASL Visits), not unique participants. Repeated visits SHALL remain separate rated units; this labeling SHALL NOT change eligibility, resolution, Kappa, confidence intervals, agreement rates, or persisted schema.

#### Scenario: Repeated visits retain rated observation counts

- **WHEN** two reviewers rate both visits of each of three eligible participants
- **THEN** agreement n SHALL remain 6 and display as Number of Subject-Sessions, not 6 subjects or 3 rated units

The section SHALL NOT be rendered in single-reviewer mode.

The separate QC Summary Initial Agreement Rate SHALL remain percentage-only. Markdown/HTML agreement exports SHALL include agreed/total counts for the overall rate but SHALL retain percentage-only per-group rates.

#### Scenario: Agreement section rendered in multi-reviewer mode

- **WHEN** the Preview step is loaded in multi-reviewer mode with computed agreement statistics
- **THEN** the "Inter-Rater Agreement" accordion panel SHALL be visible, showing the overall Kappa value, initial agreement rate, per-group breakdown, and small-sample guidance

#### Scenario: Agreement section hidden in single-reviewer mode

- **WHEN** the Preview step is loaded in single-reviewer mode
- **THEN** no "Inter-Rater Agreement" section SHALL be rendered in the QC Summary accordion

#### Scenario: Kappa displayed with confidence interval

- **WHEN** the computed Kappa is 0.82 with CI [0.71, 0.90]
- **THEN** the overall statistics table SHALL display `"κ = 0.82 [0.71, 0.90]"` in the Kappa row

#### Scenario: Defined Kappa without a usable confidence interval

- **WHEN** κ is 1 but the participant-level interval is unavailable
- **THEN** preview, Markdown and HTML SHALL display `"κ = 1.00 (95% CI unavailable)"` overall or `"1.00 (95% CI unavailable)"` in a group row

#### Scenario: Per-group N/A for small groups

- **WHEN** a MetadataGroup has insufficient data (`kappa: null`)
- **THEN** the per-group table row for that group SHALL display `"N/A"` in the Kappa column and still display the initial agreement rate

#### Scenario: Per-group preview rate includes counts without changing exports

- **WHEN** a group's single eligible SubjectSession has unanimous reviewer verdicts
- **THEN** its Inter-Rater Agreement preview row SHALL show `"100% (1/1)"` and Kappa `"N/A"`, and its QC Summary and Markdown/HTML per-group rates SHALL show `"100%"`.

### Requirement: Pure TypeScript Implementation

All inter-rater agreement computations (Cohen's κ, Fleiss' κ, confidence intervals, agreement rates) SHALL be implemented in pure TypeScript without external statistical library dependencies. The statistical implementation SHALL reside in `src/lib/interRaterAgreement.ts`; preview eligibility and per-group orchestration SHALL remain in the preview payload builder.

#### Scenario: No external dependency imported

- **WHEN** `src/lib/interRaterAgreement.ts` is inspected
- **THEN** the file SHALL contain no `import` statements referencing packages outside the project's existing dependency tree (no `jstat`, `simple-statistics`, `mathjs`, etc.)

#### Scenario: Module exports expected functions

- **WHEN** `src/lib/interRaterAgreement.ts` is imported
- **THEN** it SHALL export at minimum `cohensKappa` and `fleissKappa` functions with the signatures defined in this spec
