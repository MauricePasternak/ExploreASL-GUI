import type { ImportLifecycle } from "../schemas/importSchemas";
import type { ProcessingPhase } from "../schemas/processingSchemas";

export function isActiveRunPhase(phase: ImportLifecycle | ProcessingPhase): boolean {
  return ["preparing", "running", "finalizing", "cancelling"].includes(phase);
}

/** Navigation, close, and update guards also honor the legacy running flag. */
export function isImportActive(state: { importPhase: ImportLifecycle; importRunning: boolean }) {
  return state.importRunning || isActiveRunPhase(state.importPhase);
}
