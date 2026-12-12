import type { ProcessingRunSnapshot, SubjectModuleStatus } from "../schemas/processingSchemas";
import { normalizeAslRunId } from "./aslRun";

type Target = ProcessingRunSnapshot["expectedTargets"][number];

function targetKey({ module, subjectSession, run }: Target | SubjectModuleStatus) {
  return `${module}:${subjectSession ?? ""}:${run == null ? "" : normalizeAslRunId(run)}`;
}

/** Watcher updates are provisional. At settlement use only the native target audit. */
export function processingProgress(expected: Target[], live: SubjectModuleStatus[]) {
  const ready = new Set(live.filter((s) => s.status === "complete").map(targetKey));
  const modules: Record<string, { complete: number; total: number }> = {};
  const targets: Target[] = [];
  for (const target of expected) {
    const complete = target.complete || ready.has(targetKey(target));
    const count = (modules[target.module] ??= { complete: 0, total: 0 });
    count.total++;
    if (complete) count.complete++;
    if (targets.length < 50) targets.push({ ...target, complete });
  }
  return { modules, targets, truncated: expected.length > targets.length };
}
