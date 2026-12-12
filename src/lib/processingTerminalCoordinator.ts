import {
  captureProjectLease,
  isCurrentProjectLease,
  isProjectWorkAccepted,
  registerProjectTask,
  type ProjectLease,
} from "./projectLifecycle";
import { clearProcessingListeners, useProcessingStore } from "../stores/processingStore";
import { useProjectStore } from "../stores/projectStore";
import { projectRequest } from "./projectPersistence";
import { commands } from "./ipc";
import type { ProcessingRunSnapshot } from "../schemas/processingSchemas";

function ownsTerminal(snapshot: ProcessingRunSnapshot, lease: ProjectLease) {
  const state = useProcessingStore.getState();
  const project = useProjectStore.getState().project;
  return (
    isCurrentProjectLease(lease) &&
    project?.projectMeta.id === lease.projectId &&
    project.projectMeta.rootPath === lease.rootPath &&
    snapshot.projectRoot === lease.rootPath &&
    state.attachmentGeneration === lease.generation &&
    state.terminalRunId === snapshot.runId &&
    state.snapshot?.terminalRevision === snapshot.terminalRevision
  );
}

export function reconcileProcessingTerminal(lease = captureProjectLease()): Promise<void> {
  const snapshot = useProcessingStore.getState().snapshot;
  const project = useProjectStore.getState().project;
  if (
    !lease ||
    !project ||
    !snapshot ||
    !isCurrentProjectLease(lease) ||
    snapshot.terminalRevision === null ||
    snapshot.availableAction !== "acknowledge" ||
    !ownsTerminal(snapshot, lease) ||
    !isProjectWorkAccepted()
  )
    return Promise.resolve();
  const terminalRevision = snapshot.terminalRevision;
  const operation = async () => {
    try {
      if (!ownsTerminal(snapshot, lease)) return;
      const accepted = await projectRequest("reconcile_processing_result", () =>
        commands.reconcileProcessingResult(
          project.activationGeneration,
          snapshot.runId,
          terminalRevision,
        ),
      );
      if (!ownsTerminal(snapshot, lease)) return;
      useProjectStore.getState().acceptSnapshot(accepted);
      clearProcessingListeners(snapshot.runId);
      useProcessingStore.setState({
        terminalRunId: null,
        availableAction: "none",
        processingError: null,
      });
    } catch (error) {
      if (ownsTerminal(snapshot, lease))
        useProcessingStore.setState({
          processingError:
            "Could not save or confirm the processing result. Check project folder permissions and free space, then reopen the project to retry.",
        });
      throw error;
    }
  };
  return registerProjectTask(operation);
}
