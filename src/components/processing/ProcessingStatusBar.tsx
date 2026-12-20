import { Group, Text } from "@mantine/core";

import type {
  ProcessingRunSnapshot,
  SubjectInfo,
  SubjectModuleStatus,
} from "../../schemas/processingSchemas";
import { useProcessingStore } from "../../stores/processingStore";
import { indexSubjectStatuses, summarizeAslRuns } from "./subjectStatusIndex";

const MODULE_LABELS: Record<string, string> = {
  structural: "Structural",
  asl: "ASL",
  population: "Population",
};

/**
 * Compute per-module completion: for each module present in the statuses,
 * count distinct subject-sessions and how many of those are "complete".
 */
function computeModuleStats(
  statuses: SubjectModuleStatus[],
  subjects: SubjectInfo[],
  targets: ProcessingRunSnapshot["expectedTargets"],
) {
  const runs = new Map<string, string[]>();
  for (const target of targets) {
    if (target.module !== "asl" || !target.subjectSession || !target.run) continue;
    const expected = runs.get(target.subjectSession) ?? [];
    expected.push(target.run);
    runs.set(target.subjectSession, expected);
  }
  for (const subject of subjects) {
    if (!runs.has(subject.subjectSession)) runs.set(subject.subjectSession, subject.aslRuns);
  }

  const moduleMap = new Map<string, { total: number; complete: number }>();
  for (const entries of indexSubjectStatuses(statuses).values()) {
    const { module, subjectSession } = entries[0];
    const counts = moduleMap.get(module) ?? { total: 0, complete: 0 };
    counts.total++;
    const complete =
      module === "asl"
        ? summarizeAslRuns(entries, runs.get(subjectSession)).status === "complete"
        : entries.some((entry) => entry.status === "complete");
    if (complete) counts.complete++;
    moduleMap.set(module, counts);
  }

  // Return in a stable order: structural → asl → population → anything else
  const ORDER = ["structural", "asl", "population"];
  const sorted = [...moduleMap.entries()].sort(
    (a, b) =>
      (ORDER.indexOf(a[0]) === -1 ? 99 : ORDER.indexOf(a[0])) -
      (ORDER.indexOf(b[0]) === -1 ? 99 : ORDER.indexOf(b[0])),
  );

  return sorted.map(([mod, { total, complete }]) => ({
    module: mod,
    label: MODULE_LABELS[mod] ?? mod,
    completeCount: complete,
    totalCount: total,
  }));
}

export default function ProcessingStatusBar() {
  const processingPhase = useProcessingStore((s) => s.processingPhase);
  const subjectStatuses = useProcessingStore((s) => s.subjectStatuses);
  const availableSubjects = useProcessingStore((s) => s.availableSubjects);
  const activeTargets = useProcessingStore((s) =>
    s.snapshot?.runId === s.activeRunId ? s.snapshot?.expectedTargets : undefined,
  );

  if (processingPhase === "idle") {
    return null;
  }

  const moduleStats = computeModuleStats(subjectStatuses, availableSubjects, activeTargets ?? []);

  return (
    <Group gap="xs" align="center" data-testid="processing-status-bar">
      {moduleStats.length > 0 && (
        <Text size="sm" data-testid="processing-status-bar-progress">
          {moduleStats.map((m) => `${m.label} ${m.completeCount}/${m.totalCount}`).join(" · ")}
        </Text>
      )}
    </Group>
  );
}
