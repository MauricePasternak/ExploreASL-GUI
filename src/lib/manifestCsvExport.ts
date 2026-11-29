import type { SubjectInfo } from "../schemas/processingSchemas";
import type { ManifestUiState, ManifestVerdict } from "../schemas/project";
import { originalVerdict, resolvedVerdict, type ReviewUnit } from "../stores/manifestStore";

export function escapeCsvField(value: string, delimiter: "," | "\t" = ","): string {
  const normalized = value.replace(/\r\n?|\n/g, "\n");
  const protectedValue = /^[=+\-@]/.test(normalized) ? `\t${normalized}` : normalized;
  return protectedValue.includes(delimiter) || /["\n]/.test(protectedValue)
    ? `"${protectedValue.replace(/"/g, '""')}"`
    : protectedValue;
}

export function selectFinalVerdict(
  originals: (ManifestVerdict | undefined)[],
  resolution?: ManifestVerdict,
): ManifestVerdict | undefined {
  if (!originals.length || originals.some((verdict) => verdict === undefined)) return undefined;
  if (resolution) return resolution;
  return originals.every((verdict) => verdict?.status === originals[0]?.status)
    ? originals[0]
    : undefined;
}

export function generateRatingsTable(
  manifest: ManifestUiState | undefined,
  subjects: SubjectInfo[],
  units: ReviewUnit[],
  delimiter: "," | "\t" = ",",
): string {
  const reviewers = manifest?.reviewers ?? [];
  const filesByVisit = new Map(
    subjects.map((subject) => [subject.subjectSession, subject.sourceFiles ?? []]),
  );
  const rows = [
    [
      "Subject",
      "Session",
      "Run",
      "Scan files",
      ...reviewers.flatMap((reviewer, index) =>
        ["verdict", "reason", "comments"].map(
          (field) => `Reviewer ${index + 1} (${reviewer.label}) ${field}`,
        ),
      ),
      "Initial agreement",
      "Final verdict",
      "Resolution reason",
      "Resolution comments",
    ],
    ...units.map((unit) => {
      const originals = reviewers.map((reviewer) => originalVerdict(manifest, reviewer.id, unit));
      const complete =
        reviewers.length > 0 && originals.every(Boolean) && unit.qcState !== "no_info";
      const resolution = complete ? resolvedVerdict(manifest, unit) : undefined;
      return [
        unit.subject,
        unit.session,
        unit.run,
        (filesByVisit.get(unit.subjectSession) ?? [])
          .filter((file) => (file.aslRun ?? undefined) === unit.run)
          .map((file) => file.relativeFilename)
          .join("\n"),
        ...originals.flatMap((verdict) => [verdict?.status, verdict?.reason, verdict?.notes]),
        complete && reviewers.length > 1
          ? new Set(originals.map((verdict) => verdict?.status)).size === 1
            ? "unanimous"
            : "split"
          : undefined,
        complete ? selectFinalVerdict(originals, resolution)?.status : undefined,
        resolution?.reason,
        resolution?.notes,
      ];
    }),
  ];
  return rows
    .map((row) => row.map((value) => escapeCsvField(value ?? "", delimiter)).join(delimiter))
    .join("\n");
}
