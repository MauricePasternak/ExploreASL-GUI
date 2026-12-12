import { aslRunsEqual } from "../../lib/aslRun";
import type { LogFileInfo } from "../../lib/logViewer";
import type { SubjectInfo } from "../../schemas/processingSchemas";
import { getEntriesFor, summarizeAslRuns, type SubjectStatusIndex } from "./subjectStatusIndex";

export type ModuleDisplayStatus = "complete" | "incomplete" | "pending" | "skipped" | "outdated";

export type LogBadgeVariant = "errors" | "logs" | "no-logs";

export function resolveLogBadge(
  moduleStatus: ModuleDisplayStatus,
  logFiles: LogFileInfo[] | undefined,
): LogBadgeVariant {
  if (moduleStatus === "incomplete" || logFiles?.some((file) => file.hasError)) return "errors";
  return logFiles?.length ? "logs" : "no-logs";
}

export function subjectLogErrorMap(files: LogFileInfo[], index: SubjectStatusIndex) {
  const map: Record<string, boolean> = {};
  for (const file of files) {
    const entries = getEntriesFor(index, file.subjectSession, file.module);
    map[file.filename] =
      file.hasError ||
      entries.some((entry) => entry.status === "incomplete" && aslRunsEqual(entry.run, file.run));
  }
  return map;
}

export function resolveModuleDisplay(
  subjectInfo: SubjectInfo,
  module: "structural" | "asl",
  index: SubjectStatusIndex,
): ModuleDisplayStatus {
  if (module === "structural" && !subjectInfo.hasStructural) return "skipped";
  if (module === "asl" && !subjectInfo.hasASL) return "skipped";

  const entries = getEntriesFor(index, subjectInfo.subjectSession, module);
  if (module === "asl") return summarizeAslRuns(entries, subjectInfo.aslRuns).status;
  const entry = entries[0];
  if (!entry) return "pending";
  if (entry.status === "complete") {
    return entry.bids2legacyExists === false ? "outdated" : "complete";
  }
  if (entry.status === "incomplete") return "incomplete";
  if (entry.status === "outdated") return "outdated";
  return "pending";
}
