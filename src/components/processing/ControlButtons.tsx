import { Button, Group, Modal, Stack, Text } from "@mantine/core";
import { memo, useCallback, useState } from "react";
import { Virtuoso } from "react-virtuoso";

import { useProcessingStore, type ProcessingStartAttempt } from "../../stores/processingStore";
import { useProjectStore } from "../../stores/projectStore";
import { captureProjectLease, isCurrentProjectLease } from "../../lib/projectLifecycle";
import {
  commitBidsProjectMutations,
  preflightBidsSetupRepair,
  type SetupPlan,
} from "../../lib/bids/setup";
import {
  CompletedSubjectEntry,
  findCompletedSubjects,
  getButtonProps,
} from "./ControlButton.helpers";

// ---------------------------------------------------------------------------
// ConfirmReprocessDialog
// ---------------------------------------------------------------------------
function ConfirmReprocessDialog({
  opened,
  onClose,
  onConfirm,
  entries,
}: {
  opened: boolean;
  onClose: () => void;
  onConfirm: () => void;
  entries: CompletedSubjectEntry[];
}) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title="Run completed subjects again?"
      data-testid="confirm-reprocess-dialog"
      attributes={{ close: { "data-testid": "confirm-reprocess-dialog-close" } }}
    >
      <Text size="sm">
        {entries.length} subject{entries.length === 1 ? " has" : "s have"} already finished the
        selected modules. Starting again will overwrite their existing results.
      </Text>
      <div
        style={{
          height: Math.min(entries.length * 28, 300),
          marginTop: "var(--mantine-spacing-sm)",
        }}
      >
        <Virtuoso
          data={entries}
          itemContent={(_index, entry) => (
            <div style={{ padding: "2px 0" }}>
              <Text size="sm" component="span" ff="monospace">
                {entry.subjectSession}
              </Text>
              {" — "}
              {entry.modules.map((m) => (m === "asl" ? "ASL" : "Structural")).join(", ")}
            </div>
          )}
        />
      </div>
      <Group justify="flex-end" mt="md">
        <Button variant="default" onClick={onClose} data-testid="confirm-reprocess-cancel">
          Cancel
        </Button>
        <Button color="orange" onClick={onConfirm} data-testid="confirm-reprocess-confirm">
          Run again
        </Button>
      </Group>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface ControlButtonsProps {
  startDisabled?: boolean;
  getStartAttempt: () => ProcessingStartAttempt | null;
}

const ControlButtons = memo(function ControlButtons({
  startDisabled = false,
  getStartAttempt,
}: ControlButtonsProps) {
  const phase = useProcessingStore((s) => s.processingPhase);
  const startProcessing = useProcessingStore((s) => s.startProcessing);
  const killProcessing = useProcessingStore((s) => s.killProcessing);
  const confirmProcessingStopped = useProcessingStore((s) => s.confirmProcessingStopped);
  const availableAction = useProcessingStore((s) => s.availableAction);
  const actionPending = useProcessingStore((s) => s.actionPending);
  const terminalRunId = useProcessingStore((s) => s.terminalRunId);
  const bidsCompatibilityError = useProcessingStore((s) => s.bidsCompatibilityError);
  const clearBidsCompatibilityError = useProcessingStore((s) => s.clearBidsCompatibilityError);
  const projectRoot = useProjectStore((s) => s.project?.projectMeta.rootPath ?? null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reprocessEntries, setReprocessEntries] = useState<CompletedSubjectEntry[]>([]);
  const [reprocessAttempt, setReprocessAttempt] = useState<ProcessingStartAttempt | null>(null);
  const [repairPlan, setRepairPlan] = useState<SetupPlan | null>(null);
  const [repairError, setRepairError] = useState<string | null>(null);
  const [repairLoading, setRepairLoading] = useState(false);

  const { label, color, icon: Icon, action } = getButtonProps(phase, availableAction);
  const isStartAction = action === "start";

  const handleClick = useCallback(async () => {
    if (action === "kill") {
      setConfirmOpen(true);
    } else if (action === "start") {
      const lease = captureProjectLease();
      try {
        await useProjectStore.getState().flushEdits();
      } catch {
        return;
      }
      if (lease && !isCurrentProjectLease(lease)) return;
      const attempt = getStartAttempt();
      if (!attempt) return;
      const config = useProjectStore.getState().project?.uiState.processing?.config;
      if (!config) return;

      const completed = findCompletedSubjects(config.subjects, config.modules, attempt.statuses);

      if (completed.length > 0) {
        setReprocessEntries(completed);
        setReprocessAttempt(attempt);
      } else {
        void startProcessing(attempt).catch(() => undefined);
      }
    }
  }, [action, startProcessing, getStartAttempt]);

  const handleConfirmKill = useCallback(() => {
    setConfirmOpen(false);
    killProcessing();
  }, [killProcessing]);

  const handleCancelKill = useCallback(() => {
    setConfirmOpen(false);
  }, []);

  const handleConfirmReprocess = useCallback(async () => {
    setReprocessEntries([]);
    try {
      await useProjectStore.getState().flushEdits();
      if (!reprocessAttempt?.isCurrent()) return;
      await startProcessing(reprocessAttempt);
    } catch {
      // Edit and processing errors retain their existing owners.
    }
  }, [startProcessing, reprocessAttempt]);

  const handleCancelReprocess = useCallback(() => {
    setReprocessEntries([]);
  }, []);

  const handleCompatibilityErrorClose = useCallback(() => {
    void clearBidsCompatibilityError();
  }, [clearBidsCompatibilityError]);

  const handleReviewRepair = useCallback(async () => {
    if (!projectRoot) return;
    setRepairLoading(true);
    setRepairError(null);
    try {
      setRepairPlan(await preflightBidsSetupRepair(projectRoot));
    } catch (error) {
      setRepairError(
        error instanceof Error ? error.message : "Could not inspect BIDS setup repair.",
      );
    } finally {
      setRepairLoading(false);
    }
  }, [projectRoot]);

  const handleCommitRepair = useCallback(async () => {
    if (!repairPlan || repairPlan.conflicts.length > 0) return;
    setRepairLoading(true);
    try {
      await commitBidsProjectMutations(repairPlan.planId);
      setRepairPlan(null);
      setRepairError(null);
      void clearBidsCompatibilityError();
    } catch (error) {
      setRepairError(error instanceof Error ? error.message : "BIDS setup repair failed.");
    } finally {
      setRepairLoading(false);
    }
  }, [clearBidsCompatibilityError, repairPlan]);

  return (
    <>
      <Group gap="sm" data-testid="control-buttons">
        <Button
          leftSection={<Icon size={16} />}
          color={color}
          variant={isStartAction ? "filled" : "light"}
          onClick={handleClick}
          disabled={
            action === "wait" ||
            (action === "kill" &&
              ((availableAction !== "stop" && availableAction !== "retryCleanup") ||
                actionPending)) ||
            (isStartAction && (startDisabled || actionPending || terminalRunId !== null))
          }
          data-testid={isStartAction ? "start-btn" : "stop-btn"}
        >
          {action === "kill" && phase === "running" ? "Stop processing" : label}
        </Button>
      </Group>

      {availableAction === "confirmStopped" ? (
        <Stack gap="xs" data-testid="processing-interruption-confirmation">
          <Text size="sm">
            The app closed unexpectedly. MATLAB or Apptainer may still be running. Use your system's
            process manager to stop them before confirming.
          </Text>
          <Button
            color="yellow"
            onClick={() => void confirmProcessingStopped()}
            disabled={actionPending}
            data-testid="confirm-processing-stopped-btn"
          >
            I checked that processing has stopped
          </Button>
        </Stack>
      ) : null}

      <Modal
        opened={confirmOpen}
        onClose={handleCancelKill}
        title={availableAction === "retryCleanup" ? "Retry cleanup" : "Stop processing"}
        size="sm"
        data-testid="stop-confirm-modal"
        attributes={{ close: { "data-testid": "stop-confirm-modal-close" } }}
        returnFocus={false}
      >
        <Stack gap="md">
          <Text size="sm">
            {availableAction === "retryCleanup"
              ? "Try finishing cleanup for this run?"
              : "Stop this run? Work in progress will stop."}
          </Text>
          <Group justify="flex-end" gap="sm">
            <Button
              variant="default"
              size="xs"
              onClick={handleCancelKill}
              data-testid="stop-cancel-btn"
            >
              Cancel
            </Button>
            <Button
              color="red"
              size="xs"
              onClick={handleConfirmKill}
              data-testid="stop-confirm-btn"
            >
              {availableAction === "retryCleanup" ? "Retry cleanup" : "Stop"}
            </Button>
          </Group>
        </Stack>
      </Modal>

      <ConfirmReprocessDialog
        opened={reprocessEntries.length > 0}
        onClose={handleCancelReprocess}
        onConfirm={handleConfirmReprocess}
        entries={reprocessEntries}
      />

      <Modal
        opened={bidsCompatibilityError != null}
        onClose={handleCompatibilityErrorClose}
        title="BIDS setup needs repair"
        size="lg"
        data-testid="bids-compatibility-error-modal"
        attributes={{ close: { "data-testid": "bids-compatibility-error-modal-close" } }}
        returnFocus={false}
        transitionProps={{ duration: 0, exitDuration: 0 }}
      >
        <Stack gap="md">
          <Text size="sm" ff="monospace" data-testid="bids-compatibility-error-text">
            {bidsCompatibilityError ?? ""}
          </Text>
          <Text size="sm">
            Processing did not modify this project. Review and confirm a BIDS setup repair before
            retrying processing.
          </Text>
          <Group justify="flex-end" gap="sm">
            <Button
              variant="default"
              onClick={handleCompatibilityErrorClose}
              data-testid="bids-compatibility-error-close-btn"
            >
              Close
            </Button>
            <Button onClick={handleReviewRepair} data-testid="bids-repair-preflight-btn">
              Review repair
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal
        opened={repairPlan !== null || repairError !== null}
        onClose={() => {
          setRepairPlan(null);
          setRepairError(null);
        }}
        title="Review BIDS setup repair"
        data-testid="bids-repair-review-modal"
        attributes={{ close: { "data-testid": "bids-repair-review-modal-close" } }}
      >
        <Stack gap="sm">
          {repairError && (
            <Text c="red" data-testid="bids-repair-error">
              {repairError}
            </Text>
          )}
          {repairLoading && !repairPlan && (
            <Text data-testid="bids-repair-loading">Loading repair plan…</Text>
          )}
          {repairPlan?.operations.map((operation) => (
            <Stack
              key={operation.path}
              gap={0}
              data-testid={`bids-repair-operation-${operation.path.replace(/[/.]/g, "-")}`}
            >
              <Text size="sm">
                <strong>{operation.operation}</strong> {operation.path}
              </Text>
              {operation.textPreview && (
                <Text
                  ff="monospace"
                  size="xs"
                  style={{ whiteSpace: "pre-wrap" }}
                  data-testid={`bids-repair-preview-${operation.path.replace(/[/.]/g, "-")}`}
                >
                  {operation.textPreview}
                </Text>
              )}
            </Stack>
          ))}
          {repairPlan?.conflicts.map((conflict) => (
            <Text key={conflict} c="red" data-testid="bids-repair-conflict">
              {conflict}
            </Text>
          ))}
          <Group justify="flex-end">
            <Button
              variant="default"
              onClick={() => setRepairPlan(null)}
              data-testid="bids-repair-cancel-btn"
            >
              Cancel
            </Button>
            <Button
              loading={repairLoading}
              disabled={!repairPlan || repairPlan.conflicts.length > 0}
              onClick={handleCommitRepair}
              data-testid="bids-repair-confirm-btn"
            >
              Confirm repair
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
});

export default ControlButtons;
