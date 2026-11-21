import { IconPlayerPlay, IconPlayerStop } from "@tabler/icons-react";

import type {
  ProcessingAvailableAction,
  ProcessingPhase,
  SubjectModuleStatus,
} from "../../schemas/processingSchemas";

export interface CompletedSubjectEntry {
  subjectSession: string;
  modules: string[];
}

export function getButtonProps(
  phase: ProcessingPhase,
  availableAction: ProcessingAvailableAction = "none",
) {
  if ((phase === "cancelling" || phase === "finalizing") && availableAction === "retryCleanup") {
    return {
      label: "Retry cleanup",
      color: "red",
      icon: IconPlayerStop,
      action: "kill" as const,
    };
  }
  switch (phase) {
    case "running":
      return { label: "Stop", color: "red", icon: IconPlayerStop, action: "kill" as const };
    case "preparing":
      return { label: "Preparing", color: "gray", icon: IconPlayerStop, action: "wait" as const };
    case "finalizing":
      return { label: "Finalizing", color: "gray", icon: IconPlayerStop, action: "wait" as const };
    case "cancelling":
      return { label: "Cancelling", color: "gray", icon: IconPlayerStop, action: "wait" as const };
    case "interrupted":
      return {
        label: "Confirmation required",
        color: "yellow",
        icon: IconPlayerStop,
        action: "wait" as const,
      };
    case "idle":
    case "completed":
    case "failed":
    case "cancelled":
    default:
      return { label: "Start", color: "teal", icon: IconPlayerPlay, action: "start" as const };
  }
}

/**
 * Given the current processing config and subject statuses, find subjects
 * that have already completed processing for the selected Structural and/or
 * ASL modules. Only "complete" status triggers (not "outdated", "pending", etc.).
 * Population module is excluded from this check.
 */
export function findCompletedSubjects(
  selectedSubjects: string[],
  selectedModules: string[],
  subjectStatuses: SubjectModuleStatus[],
): CompletedSubjectEntry[] {
  const relevantModules = selectedModules.filter((m) => m === "structural" || m === "asl");
  if (relevantModules.length === 0) return [];

  const subjectsToCheck = selectedSubjects.length > 0 ? selectedSubjects : [];
  if (subjectsToCheck.length === 0) return [];

  const completedBySession = new Map<string, Set<string>>();
  for (const status of subjectStatuses) {
    if (status.status !== "complete" || (status.module !== "structural" && status.module !== "asl"))
      continue;
    let modules = completedBySession.get(status.subjectSession);
    if (!modules) {
      modules = new Set<string>();
      completedBySession.set(status.subjectSession, modules);
    }
    modules.add(status.module);
  }
  const result: CompletedSubjectEntry[] = [];

  for (const subjectSession of subjectsToCheck) {
    const completedModules: string[] = [];
    for (const mod of relevantModules) {
      if (completedBySession.get(subjectSession)?.has(mod)) {
        completedModules.push(mod);
      }
    }
    if (completedModules.length > 0) {
      result.push({ subjectSession, modules: completedModules });
    }
  }

  return result;
}
