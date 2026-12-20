type Verdict = "pass" | "fail";

export const KAPPA_GUIDANCE =
  "Initial agreement is the percentage of unanimous visits. Kappa adjusts for chance agreement. The approximate 95% bootstrap CI resamples participants with their eligible visits. Use caution with few participants or rare verdicts.";

export interface KappaResult {
  kappa: number | null;
  ci95Lower: number | null;
  ci95Upper: number | null;
  n: number;
  agreementRate: number;
}

const BOOTSTRAP_SAMPLES = 2_000;
// Discard at most one percentile tail's worth of undefined estimates.
const MIN_USABLE = 1_950;

interface Counts {
  visits: number;
  firstPasses: number;
  passes: number;
  agreeingPairs: number;
}

function addCounts(total: Counts, participant: Counts) {
  total.visits += participant.visits;
  total.firstPasses += participant.firstPasses;
  total.passes += participant.passes;
  total.agreeingPairs += participant.agreeingPairs;
}

function kappaFromCounts(
  { visits, firstPasses, passes, agreeingPairs }: Counts,
  reviewers: number,
): number | null {
  if (visits < 2 || passes === 0 || passes === visits * reviewers) return null;
  const observed = agreeingPairs / (visits * reviewers * (reviewers - 1));
  // Cohen uses separate reviewer margins; Fleiss uses the pooled margin for both.
  const pooled = passes / (visits * reviewers);
  const p1 = reviewers === 2 ? firstPasses / visits : pooled;
  const p2 = reviewers === 2 ? (passes - firstPasses) / visits : pooled;
  const expected = p1 * p2 + (1 - p1) * (1 - p2);
  return expected === 1 ? null : (observed - expected) / (1 - expected);
}

function percentile(sorted: number[], probability: number): number {
  const position = (sorted.length - 1) * probability;
  const lower = Math.floor(position);
  return sorted[lower] + (position - lower) * (sorted[Math.ceil(position)] - sorted[lower]);
}

function calculateKappa(
  ratings: Record<string, Verdict>[],
  participantByVisit: ReadonlyMap<string, string>,
): KappaResult {
  const reviewers = ratings.length;
  const byParticipant = new Map<string, Counts>();
  let unanimous = 0;
  for (const visit of Object.keys(ratings[0])) {
    if (!ratings.every((votes) => Object.prototype.hasOwnProperty.call(votes, visit))) continue;
    const id = participantByVisit.get(visit) ?? "";
    let counts = byParticipant.get(id);
    if (!counts) {
      counts = { visits: 0, firstPasses: 0, passes: 0, agreeingPairs: 0 };
      byParticipant.set(id, counts);
    }
    // Count pairs within each visit before summing visits into participant clusters.
    const passes = ratings.reduce((sum, votes) => sum + Number(votes[visit] === "pass"), 0);
    const fails = reviewers - passes;
    counts.visits++;
    counts.firstPasses += Number(ratings[0][visit] === "pass");
    counts.passes += passes;
    counts.agreeingPairs += passes * (passes - 1) + fails * (fails - 1);
    if (passes === 0 || fails === 0) unanimous++;
  }

  const sample = { visits: 0, firstPasses: 0, passes: 0, agreeingPairs: 0 };
  for (const counts of byParticipant.values()) addCounts(sample, counts);
  const result: KappaResult = {
    n: sample.visits,
    agreementRate: sample.visits ? unanimous / sample.visits : 0,
    kappa: kappaFromCounts(sample, reviewers),
    ci95Lower: null,
    ci95Upper: null,
  };
  if (result.kappa === null || byParticipant.size < 2 || byParticipant.has("")) return result;

  const participants = [...byParticipant.keys()].sort().map((id) => byParticipant.get(id)!);
  const estimates: number[] = [];
  let seed = 0x9e3779b9; // Local xorshift32, restarted for each analysis.
  for (let i = 0; i < BOOTSTRAP_SAMPLES; i++) {
    sample.visits = sample.firstPasses = sample.passes = sample.agreeingPairs = 0;
    for (let draw = 0; draw < participants.length; draw++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      const index = Math.floor(((seed >>> 0) / 2 ** 32) * participants.length);
      addCounts(sample, participants[index]);
    }
    const estimate = kappaFromCounts(sample, reviewers);
    if (estimate !== null && Number.isFinite(estimate)) estimates.push(estimate);
  }
  if (estimates.length >= MIN_USABLE) {
    estimates.sort((a, b) => a - b);
    result.ci95Lower = percentile(estimates, 0.025);
    result.ci95Upper = percentile(estimates, 0.975);
  }
  return result;
}

export function cohensKappa(
  verdicts1: Record<string, Verdict>,
  verdicts2: Record<string, Verdict>,
  participantByVisit: ReadonlyMap<string, string>,
): KappaResult {
  return calculateKappa([verdicts1, verdicts2], participantByVisit);
}

export function fleissKappa(
  verdictsByReviewer: Record<string, Record<string, Verdict>>,
  participantByVisit: ReadonlyMap<string, string>,
): KappaResult {
  const ratings = Object.values(verdictsByReviewer);
  if (ratings.length <= 2) {
    return { kappa: null, ci95Lower: null, ci95Upper: null, n: 0, agreementRate: 0 };
  }
  return calculateKappa(ratings, participantByVisit);
}

export function formatKappa(
  kappa: number | null,
  ci95Lower: number | null,
  ci95Upper: number | null,
): string {
  if (kappa === null || !Number.isFinite(kappa)) return "N/A";
  if (
    ci95Lower === null ||
    ci95Upper === null ||
    !Number.isFinite(ci95Lower) ||
    !Number.isFinite(ci95Upper)
  ) {
    return `${kappa.toFixed(2)} (95% CI unavailable)`;
  }

  return `${kappa.toFixed(2)} [${ci95Lower.toFixed(2)}, ${ci95Upper.toFixed(2)}]`;
}
