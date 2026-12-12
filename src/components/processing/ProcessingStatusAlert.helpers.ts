import { useGlobalStore } from "../../stores/globalStore";
import { useProjectStore } from "../../stores/projectStore";
import type { SubjectInfo, SubjectModuleStatus } from "../../schemas/processingSchemas";
import {
  hasMissingParameterSwitches,
  SWITCH_CONFIRMATION_GUIDANCE,
} from "../../lib/dataParDefaults";

export interface PreflightResult {
  errors: string[];
  warnings: string[];
  ready: boolean;
  state: AlertState;
}

export type AlertState = "idle" | "error" | "warning" | "ready";

export function getProcessingPreflight(
  availableSubjects: SubjectInfo[],
  subjectStatuses: SubjectModuleStatus[],
  systemCores: number,
  project = useProjectStore.getState().project,
  global = useGlobalStore.getState(),
): PreflightResult | null {
  const config = project?.uiState.processing?.config;
  if (!config) return null;
  const dataPar = project?.dataPar;
  const {
    settings: { executionProfiles },
    profileValidationState,
    hasValidProfile,
    getProfileById,
  } = global;
  const subjectsBySession = new Map<string, SubjectInfo>();
  for (const subject of availableSubjects) {
    if (!subjectsBySession.has(subject.subjectSession)) {
      subjectsBySession.set(subject.subjectSession, subject);
    }
  }
  const orphanedSubjects = (() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const s of subjectStatuses) {
      if (s.module === "population") continue;
      if (subjectsBySession.has(s.subjectSession)) continue;
      if (seen.has(s.subjectSession)) continue;
      seen.add(s.subjectSession);
      out.push(s.subjectSession);
    }
    return out;
  })();

  const configSubjects = config?.subjects;
  const configModules = config?.modules;
  const configSelectedProfileId = config?.selectedProfileId;
  const configWorkers = config?.workers;

  const result = (() => {
    const errors: string[] = [];
    const warnings: string[] = [];
    if (hasMissingParameterSwitches(dataPar)) errors.push(SWITCH_CONFIRMATION_GUIDANCE);

    const populationOnly = configModules?.length === 1 && configModules[0] === "population";

    if (!configSubjects?.length && !populationOnly) {
      errors.push("No subjects selected. Select at least one subject.");
    }

    if (!configModules?.length) {
      errors.push("No processing modules selected. Select Structural, ASL, or Population.");
    }
    const missingSubjects = configSubjects.filter((subject) => !subjectsBySession.has(subject));
    if (missingSubjects.length) {
      errors.push(`Selected sessions are not in this project: ${missingSubjects.join(", ")}`);
    }

    if (!executionProfiles.length) {
      errors.push("No valid execution profile configured. Add one in Settings.");
    } else if (!configSelectedProfileId?.trim()) {
      if (!hasValidProfile()) {
        errors.push("No valid execution profile configured. Add one in Settings.");
      } else {
        errors.push("No execution profile selected.");
      }
    } else {
      const profile = getProfileById(configSelectedProfileId);
      if (!profile) {
        errors.push("Selected execution profile not found. Choose another in Settings.");
      } else {
        const validation = profileValidationState[profile.id];
        if (!validation?.valid) {
          const detail = validation?.errors?.join("; ") ?? "Profile validation failed";
          errors.push(`Execution profile "${profile.label}" is invalid: ${detail}`);
        }
      }
    }

    const workers = configWorkers ?? 0;
    if (workers < 1) {
      errors.push("Worker count must be at least 1.");
    }
    if (systemCores > 0 && workers > systemCores) {
      errors.push(`Worker count (${workers}) exceeds available CPU cores (${systemCores}).`);
    }

    if (configModules?.includes("population") && workers !== 1) {
      errors.push(
        "Population module requires exactly 1 worker (single-threaded for atlas/group statistics).",
      );
    }

    if (configModules?.includes("asl") && configSubjects?.length) {
      const subjectsLackingASL: string[] = [];
      const collisions = new Set<string>();
      let multiPldExample: string | undefined;
      for (const session of configSubjects) {
        const subject = subjectsBySession.get(session);
        if (!subject) continue;
        if (subject.hasASL === false) subjectsLackingASL.push(session);
        // aslRuns is deduplicated; sourceFiles retains each normalized image-to-run mapping.
        const runs = new Set<string>();
        for (const file of subject.sourceFiles ?? []) {
          const run = file.aslRun;
          if (run == null) continue;
          if (file.multiPld) multiPldExample ??= file.relativeFilename;
          if (runs.has(run)) collisions.add(`${session} (ASL_${run})`);
          runs.add(run);
        }
      }

      if (subjectsLackingASL.length > 0) {
        errors.push(
          `Cannot run ASL module because some selected subjects lack ASL data: ${subjectsLackingASL.join(", ")}`,
        );
      }
      if (collisions.size) {
        const examples = [...collisions].slice(0, 5).join(", ");
        const more = collisions.size > 5 ? ` (+${collisions.size - 5} more)` : "";
        errors.push(
          `Multiple ASL images map to the same run: ${examples}${more}. Use distinct numeric BIDS run labels (e.g. run-1 and run-2) or deselect the affected sessions.`,
        );
      }
      if (multiPldExample && dataPar?.bUseExternalQuantification === false) {
        warnings.push(
          `Multi-PLD ASL detected in ${multiPldExample}. ExploreASL v2.0.0_BETA cannot quantify multi-PLD data internally. Review “Use external quantification” in Parameters before starting.`,
        );
      }
    }

    if (configSubjects?.length && workers > configSubjects.length) {
      warnings.push(
        `Only ${configSubjects.length} worker${configSubjects.length === 1 ? "" : "s"} will run for ${configSubjects.length} selected session${configSubjects.length === 1 ? "" : "s"}.`,
      );
    }

    if (orphanedSubjects.length > 0) {
      warnings.push(
        `${orphanedSubjects.length} session${orphanedSubjects.length === 1 ? "" : "s"} in earlier processing results ${orphanedSubjects.length === 1 ? "is" : "are"} not in this project: ${orphanedSubjects.slice(0, 5).join(", ")}${orphanedSubjects.length > 5 ? ` (+${orphanedSubjects.length - 5} more)` : ""}`,
      );
    }

    return { errors, warnings, ready: errors.length === 0 };
  })();

  const state: AlertState = (() => {
    const hasSelection = (configModules?.length ?? 0) > 0 || (configSubjects?.length ?? 0) > 0;
    if (!hasSelection) return "idle";
    if (result.errors.length > 0) return "error";
    if (result.warnings.length > 0) return "warning";
    return "ready";
  })();
  return { ...result, state };
}
