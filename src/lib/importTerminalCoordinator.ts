/** Persist native terminal import authority before exact-run acknowledgement. */
import { commands, unwrap } from "./ipc";
import {
  captureProjectLease,
  isCurrentProjectLease,
  isProjectWorkAccepted,
  registerProjectTask,
  type ProjectLease,
} from "./projectLifecycle";
import { useImportStore } from "../stores/importStore";
import { useProjectStore } from "../stores/projectStore";
import { ImportRunSnapshotSchema, type ImportRunSnapshot } from "../schemas/importSchemas";
import { projectRequest } from "./projectPersistence";

function ownsTerminal(runId: string, lease: ProjectLease): boolean {
  const project = useProjectStore.getState().project;
  return (
    isCurrentProjectLease(lease) &&
    project?.projectMeta.id === lease.projectId &&
    project.projectMeta.rootPath === lease.rootPath &&
    useImportStore.getState().terminalRunId === runId
  );
}

export function reconcileImportTerminal(
  runId: string,
  lease: ProjectLease | null = captureProjectLease(),
): Promise<void> {
  if (
    !lease ||
    !isCurrentProjectLease(lease) ||
    !isProjectWorkAccepted() ||
    useImportStore.getState().confirmationRequired ||
    !ownsTerminal(runId, lease)
  )
    return Promise.resolve();
  const state = useImportStore.getState();
  const qualifies =
    useProjectStore.getState().project?.projectMeta.dataSource === "dicom" &&
    ["completed", "failed", "cancelled", "interrupted"].includes(state.importPhase) &&
    (state.importSummary?.succeeded ?? 0) > 0;
  // Register a thunk, not an already-started promise. Closing a project must
  // either drain this terminal save/acknowledgement or reject it before any
  // project mutation begins.
  const operation = async () => {
    try {
      if (!ownsTerminal(runId, lease)) return;
      const accepted = await projectRequest("reconcile_import_result", () =>
        commands.reconcileImportResult(
          useProjectStore.getState().project!.activationGeneration,
          runId,
        ),
      );
      if (ownsTerminal(runId, lease)) {
        useProjectStore.getState().acceptSnapshot(accepted);
        useImportStore.setState({ terminalRunId: null, ownershipGeneration: null });
        return true;
      }
    } catch (error) {
      if (ownsTerminal(runId, lease)) {
        useImportStore.setState({
          importRunError: `Failed import terminal reconciliation: ${error instanceof Error ? error.message : String(error)}`,
        });
      }
      throw error;
    }
  };
  return registerProjectTask(operation).then((reconciled) => {
    if (
      reconciled &&
      qualifies &&
      isCurrentProjectLease(lease) &&
      useImportStore.getState().terminalRunId === null &&
      useImportStore.getState().activeRunId === null
    ) {
      void useImportStore.getState().runBidsValidation(runId);
    }
  });
}

/** Activation-level reconciliation. Components consume same coordinator but
 * terminal save/ack does not depend on Step 5 mounting. */
export async function reconcileImportRunForActivation(): Promise<ImportRunSnapshot | null> {
  const lease = captureProjectLease();
  if (!lease || !isCurrentProjectLease(lease)) return null;
  const raw = await unwrap(commands.getActiveImportRun());
  if (!isCurrentProjectLease(lease)) return null;
  if (raw == null) return null;
  const snapshot = ImportRunSnapshotSchema.parse(raw);
  useImportStore.getState().bindImportRunSnapshot(snapshot);
  if (
    ["completed", "failed", "cancelled", "interrupted"].includes(snapshot.lifecycle) &&
    !snapshot.confirmationRequired
  ) {
    await reconcileImportTerminal(snapshot.runId, lease);
  }
  return snapshot;
}
