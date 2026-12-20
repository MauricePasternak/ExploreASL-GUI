import type { PairReview, RunEndpoint } from "../generated/bindings";
import type { SubjectInfo } from "../schemas/processingSchemas";
import type { ScanIdentity } from "../stores/visualizationStore";

export function sameEndpoint(a: RunEndpoint, b: RunEndpoint): boolean {
  return a.subjectSession === b.subjectSession && a.run === b.run;
}

export function matchesPair(review: PairReview, a: RunEndpoint, b: RunEndpoint): boolean {
  return (
    (sameEndpoint(review.reference, a) && sameEndpoint(review.compared, b)) ||
    (sameEndpoint(review.reference, b) && sameEndpoint(review.compared, a))
  );
}

export function pairIdentity(a: RunEndpoint, b: RunEndpoint): string {
  return JSON.stringify([a, b].map(({ subjectSession, run }) => [subjectSession, run]).sort());
}

export function endpointLabel(endpoint: RunEndpoint): string {
  return `${endpoint.subjectSession} · ASL_${endpoint.run}`;
}

export const PAIR_CHOICES = {
  interpretable: "Interpretable",
  needsReview: "Needs review",
  notComparable: "Not comparable",
} as const;

// Population tokens must be recognized before normalization; processing's legacy
// normalizer intentionally defaults unknown tokens to run 1.
function canonicalRun(raw: string): string | null {
  const digits = /^(?:ASL_|asl_)?([0-9]+)$/.exec(raw)?.[1];
  const run = digits ? Number(digits) : 0;
  return Number.isInteger(run) && run > 0 && run <= 0xffffffff ? String(run) : null;
}

export function acquiredRuns(visit: SubjectInfo): string[] {
  return [
    ...new Set(
      (visit.sourceFiles ?? []).flatMap(({ aslRun }) =>
        aslRun && canonicalRun(aslRun) === aslRun ? [aslRun] : [],
      ),
    ),
  ].sort((a, b) => Number(a) - Number(b));
}

export function acquiredVisits(inventory: SubjectInfo[]): SubjectInfo[] {
  return inventory.filter(
    (visit) =>
      inventory.filter((other) => other.subjectSession === visit.subjectSession).length === 1 &&
      acquiredRuns(visit).length > 0,
  );
}

export function resolvePairScan(
  inventory: SubjectInfo[],
  scan: ScanIdentity | null,
): RunEndpoint | null {
  if (!scan) return null;
  const run = canonicalRun(scan.run);
  const visit = acquiredVisits(inventory).find(
    (item) => item.subjectSession === scan.participantId,
  );
  return visit && run && acquiredRuns(visit).includes(run)
    ? { subjectSession: visit.subjectSession, run }
    : null;
}
