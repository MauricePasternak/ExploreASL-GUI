import { Button, Group, Modal, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { platform } from "@tauri-apps/plugin-os";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type DownloadEvent, type Update } from "@tauri-apps/plugin-updater";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { useGlobalStore } from "../stores/globalStore";
import { useImportStore } from "../stores/importStore";
import { useProcessingStore } from "../stores/processingStore";
import { useProjectStore } from "../stores/projectStore";
import { claimStartupUpdateCheck } from "../lib/updateStartup";
import { cancelImportRun } from "../lib/importEvents";
import { reconcileImportTerminal } from "../lib/importTerminalCoordinator";
import { showErrorNotification } from "../lib/errorNotifications";

const UPDATE_AVAILABLE_NOTIFICATION_ID = "application-update-available";
const UPDATE_PROGRESS_NOTIFICATION_ID = "application-update-progress";
const UPDATE_ERROR_NOTIFICATION_ID = "application-update-error";
const UPDATE_CHECK_TIMEOUT_MS = 30_000;

interface UpdateManagerProps {
  /** Test-only override. Production callers rely on the build and E2E environment. */
  enabled?: boolean;
  renderSettings?: (updateCheckControls: ReactNode) => ReactNode;
}

function checkEnabled(enabled: boolean | undefined) {
  return enabled ?? (import.meta.env.PROD && import.meta.env.VITE_E2E !== "1");
}

function activeWork() {
  const processingPhase = useProcessingStore.getState().processingPhase;
  const { importPhase, importRunning } = useImportStore.getState();
  return {
    processing: ["preparing", "running", "finalizing", "cancelling"].includes(processingPhase),
    importing:
      ["preparing", "running", "finalizing", "cancelling"].includes(importPhase) || importRunning,
  };
}

function progressMessage(downloaded: number, contentLength: number | undefined, finished: boolean) {
  if (finished) return "Installing update…";
  if (!contentLength) return "Downloading update…";
  return `Downloading update… ${Math.min(100, Math.round((downloaded / contentLength) * 100))}%`;
}

export default function UpdateManager({ enabled, renderSettings }: UpdateManagerProps) {
  const updaterEnabled = checkEnabled(enabled);
  const [update, setUpdate] = useState<Update | null>(null);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [preparingUpdate, setPreparingUpdate] = useState(false);
  const [checking, setChecking] = useState(false);
  const [manualCheckResult, setManualCheckResult] = useState<string | null>(null);
  const checkNowRef = useRef<(() => void) | null>(null);
  const updateRef = useRef<Update | null>(null);
  const notificationVisibleRef = useRef(false);
  const updateIntentRef = useRef<"idle" | "confirming" | "preparing" | "installing">("idle");
  const installationStartedRef = useRef(false);
  const preparationStartedRef = useRef(false);

  const releaseAvailableUpdate = useCallback((availableUpdate: Update) => {
    if (
      updateRef.current !== availableUpdate ||
      notificationVisibleRef.current ||
      updateIntentRef.current !== "idle"
    ) {
      return;
    }

    updateRef.current = null;
    void availableUpdate.close().catch(() => undefined);
  }, []);

  const installUpdate = useCallback(async (availableUpdate: Update) => {
    if (installationStartedRef.current) return;
    installationStartedRef.current = true;
    updateIntentRef.current = "installing";
    notifications.hide(UPDATE_AVAILABLE_NOTIFICATION_ID);

    let downloaded = 0;
    let contentLength: number | undefined;
    notifications.show({
      id: UPDATE_PROGRESS_NOTIFICATION_ID,
      loading: true,
      title: `Updating to ${availableUpdate.version}`,
      message: "Preparing update download…",
      autoClose: false,
      position: "bottom-right",
    });

    try {
      await useProjectStore.getState().saveProject();
      await availableUpdate.download((event: DownloadEvent) => {
        if (event.event === "Started") {
          contentLength = event.data.contentLength;
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
        }

        notifications.update({
          id: UPDATE_PROGRESS_NOTIFICATION_ID,
          loading: event.event !== "Finished",
          title: `Updating to ${availableUpdate.version}`,
          message: progressMessage(downloaded, contentLength, event.event === "Finished"),
          autoClose: false,
          position: "bottom-right",
        });
      });

      const { processing, importing } = activeWork();
      if (useProjectStore.getState().isDirty || processing || importing) {
        notifications.hide(UPDATE_PROGRESS_NOTIFICATION_ID);
        showErrorNotification({
          id: UPDATE_ERROR_NOTIFICATION_ID,
          title: "Update not installed",
          message: "Project changes or active work started while the update downloaded.",
          details: "Finish or save that work, then use Settings → Updates → Check now to retry.",
        });
        updateIntentRef.current = "idle";
        installationStartedRef.current = false;
        return;
      }

      notifications.update({
        id: UPDATE_PROGRESS_NOTIFICATION_ID,
        loading: true,
        title: `Updating to ${availableUpdate.version}`,
        message: "Installing update…",
        autoClose: false,
        position: "bottom-right",
      });
      await availableUpdate.install();
    } catch (error) {
      notifications.hide(UPDATE_PROGRESS_NOTIFICATION_ID);
      showErrorNotification({
        id: UPDATE_ERROR_NOTIFICATION_ID,
        title: "Update failed",
        message: `Version ${availableUpdate.version} could not be downloaded or installed.`,
        details:
          "Check your connection and free disk space, then use Settings → Updates → Check now to retry.",
        error,
      });
      updateIntentRef.current = "idle";
      installationStartedRef.current = false;
      return;
    } finally {
      if (updateRef.current === availableUpdate) updateRef.current = null;
      void availableUpdate.close().catch(() => undefined);
    }

    try {
      if ((await platform()) === "windows") return;
      await relaunch();
    } catch (error) {
      notifications.hide(UPDATE_PROGRESS_NOTIFICATION_ID);
      showErrorNotification({
        id: UPDATE_ERROR_NOTIFICATION_ID,
        title: "Update installed",
        message: `Version ${availableUpdate.version} is installed, but automatic restart failed.`,
        details: "Restart ExploreASL GUI manually to finish the update.",
        error,
      });
    }
  }, []);

  const requestUpdate = useCallback(
    (availableUpdate: Update) => {
      if (updateRef.current !== availableUpdate || updateIntentRef.current !== "idle") return;

      const { processing, importing } = activeWork();
      if (useProjectStore.getState().isDirty || processing || importing) {
        updateIntentRef.current = "confirming";
        setUpdate(availableUpdate);
        setConfirmationOpen(true);
        return;
      }

      void installUpdate(availableUpdate);
    },
    [installUpdate],
  );

  const confirmUpdate = useCallback(async () => {
    const availableUpdate = updateRef.current ?? update;
    if (!availableUpdate || preparationStartedRef.current) return;

    preparationStartedRef.current = true;
    updateIntentRef.current = "preparing";
    setPreparingUpdate(true);
    const { processing, importing } = activeWork();
    try {
      if (processing) {
        await useProcessingStore.getState().killProcessing();
      }
      if (importing) {
        const importState = useImportStore.getState();
        if (
          !importState.activeRunId ||
          !["preparing", "running"].includes(importState.importPhase)
        ) {
          throw new Error("Import finalization must finish before installing an update.");
        }
        const snapshot = await cancelImportRun(importState.activeRunId);
        useImportStore.getState().reconcileImportRunSnapshot(snapshot);
        await reconcileImportTerminal(snapshot.runId);
      }
      await useProjectStore.getState().saveProject();

      const activeAfterPreparation = activeWork();
      if (
        useProjectStore.getState().isDirty ||
        activeAfterPreparation.processing ||
        activeAfterPreparation.importing
      ) {
        throw new Error(
          "Project state changed while preparing the update. No work was interrupted after that change.",
        );
      }
    } catch (error) {
      showErrorNotification({
        id: UPDATE_ERROR_NOTIFICATION_ID,
        title: "Update not started",
        message: "The application could not safely prepare for the update.",
        details:
          "Wait for import finalization to finish, stop any active work, and save project changes before retrying.",
        error,
      });
      updateIntentRef.current = "idle";
      preparationStartedRef.current = false;
      setPreparingUpdate(false);
      releaseAvailableUpdate(availableUpdate);
      return;
    }

    preparationStartedRef.current = false;
    setPreparingUpdate(false);
    setConfirmationOpen(false);
    await installUpdate(availableUpdate);
  }, [installUpdate, releaseAvailableUpdate, update]);

  useEffect(() => {
    if (!updaterEnabled) return;

    let disposed = false;
    let checkInProgress = false;

    function runCheck(manual: boolean) {
      if (disposed || checkInProgress) return;
      if (updateIntentRef.current !== "idle") {
        if (manual) setManualCheckResult("An update is already in progress.");
        return;
      }

      checkInProgress = true;
      if (manual) {
        notifications.hide(UPDATE_AVAILABLE_NOTIFICATION_ID);
        setManualCheckResult(null);
      }
      setChecking(true);
      void check({ timeout: UPDATE_CHECK_TIMEOUT_MS })
        .then((availableUpdate) => {
          if (disposed) {
            if (availableUpdate) void availableUpdate.close().catch(() => undefined);
            return;
          }
          if (!availableUpdate) {
            if (manual) setManualCheckResult("ExploreASL GUI is up to date.");
            return;
          }

          if (manual) {
            setManualCheckResult(
              `Version ${availableUpdate.version} is available. Close Settings to update.`,
            );
          }
          updateRef.current = availableUpdate;
          notificationVisibleRef.current = true;
          setUpdate(availableUpdate);
          notifications.show({
            id: UPDATE_AVAILABLE_NOTIFICATION_ID,
            title: "Update available",
            message: (
              <Group gap="sm" wrap="nowrap" data-testid="update-available-notification">
                <Text size="sm">Version {availableUpdate.version} is available.</Text>
                <Button
                  size="xs"
                  onClick={() => requestUpdate(availableUpdate)}
                  data-testid="update-available-action"
                >
                  Update
                </Button>
              </Group>
            ),
            autoClose: manual ? false : 10_000,
            position: "bottom-right",
            onClose: () => {
              notificationVisibleRef.current = false;
              if (manual && !disposed) {
                setManualCheckResult(`Version ${availableUpdate.version} is available.`);
              }
              releaseAvailableUpdate(availableUpdate);
            },
          });
        })
        .catch((error: unknown) => {
          if (disposed) return;
          console.warn(`[updater] ${manual ? "manual" : "startup"} update check failed`, error);
          if (manual) {
            setManualCheckResult(
              "Could not check for updates. Check your connection and try again.",
            );
          }
        })
        .finally(() => {
          checkInProgress = false;
          if (!disposed) setChecking(false);
        });
    }

    checkNowRef.current = () => runCheck(true);
    queueMicrotask(() => {
      if (
        disposed ||
        !useGlobalStore.getState().settings.checkForUpdatesAutomatically ||
        !claimStartupUpdateCheck()
      ) {
        return;
      }
      runCheck(false);
    });

    return () => {
      disposed = true;
      checkNowRef.current = null;
      notifications.hide(UPDATE_AVAILABLE_NOTIFICATION_ID);
      const availableUpdate = updateRef.current;
      if (availableUpdate && updateIntentRef.current !== "installing") {
        updateRef.current = null;
        void availableUpdate.close().catch(() => undefined);
      }
    };
  }, [updaterEnabled, releaseAvailableUpdate, requestUpdate]);

  const processingPhase = useProcessingStore((state) => state.processingPhase);
  const importPhase = useImportStore((state) => state.importPhase);
  const importRunning = useImportStore((state) => state.importRunning);
  const dirty = useProjectStore((state) => state.isDirty);
  const processing = ["preparing", "running", "finalizing", "cancelling"].includes(processingPhase);
  const importing =
    ["preparing", "running", "finalizing", "cancelling"].includes(importPhase) || importRunning;
  const confirmationAction =
    processing || importing
      ? dirty
        ? "Abort, save, and update"
        : "Abort and update"
      : dirty
        ? "Save and update"
        : "Update";
  const confirmationMessage = [
    processing ? "Processing will be aborted." : "",
    importing ? "Import will be aborted." : "",
    dirty ? "Unsaved project changes will be saved." : "",
    "Continue with the update?",
  ]
    .filter(Boolean)
    .join(" ");

  function cancelUpdate() {
    if (preparingUpdate) return;
    updateIntentRef.current = "idle";
    setConfirmationOpen(false);
    if (update) releaseAvailableUpdate(update);
  }

  return (
    <>
      {renderSettings?.(
        <>
          <Button
            variant="default"
            onClick={() => checkNowRef.current?.()}
            loading={checking}
            disabled={!updaterEnabled || confirmationOpen}
            data-testid="settings-check-for-updates"
          >
            Check now
          </Button>
          {updaterEnabled ? (
            <Text size="sm" role="status" data-testid="settings-update-check-result">
              {manualCheckResult}
            </Text>
          ) : (
            <Text size="sm" c="dimmed" data-testid="settings-updates-unavailable">
              Update checks are only available in production builds.
            </Text>
          )}
        </>,
      )}
      <Modal
        opened={confirmationOpen}
        onClose={cancelUpdate}
        title="Prepare for update"
        centered
        withCloseButton={false}
        data-testid="update-confirmation-modal"
      >
        <Stack gap="md" data-testid="update-manager">
          <Text>{confirmationMessage}</Text>
          <Group justify="flex-end">
            <Button
              variant="default"
              onClick={cancelUpdate}
              disabled={preparingUpdate}
              data-testid="update-confirmation-cancel"
            >
              Cancel
            </Button>
            <Button
              color="red"
              onClick={() => void confirmUpdate()}
              loading={preparingUpdate}
              data-testid="update-confirmation-confirm"
            >
              {confirmationAction}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}
