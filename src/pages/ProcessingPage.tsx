import { Alert, Badge, Button, Divider, Paper, Stack, Text, Title } from "@mantine/core";
import { IconBrain, IconInfoCircle } from "@tabler/icons-react";
import HeaderCard from "../components/common/HeaderCard";

import ControlButtons from "../components/processing/ControlButtons";
import ExecutionDashboard from "../components/processing/ExecutionDashboard";
import PipelineConfig from "../components/processing/PipelineConfig";
import PopulationSection from "../components/processing/PopulationSection";
import PreparingTransition from "../components/processing/PreparingTransition";
import ProcessingStatusAlert from "../components/processing/ProcessingStatusAlert";
import { getProcessingPreflight } from "../components/processing/ProcessingStatusAlert.helpers";
import SubjectSelection from "../components/processing/SubjectSelection";
import "../components/processing/Processing.css";
import { useProcessingSync } from "../hooks/useProcessingSync";
import { useProcessingStore } from "../stores/processingStore";
import { useProjectStore } from "../stores/projectStore";
import { useGlobalStore } from "../stores/globalStore";
import { useProcessingEnvironment } from "../hooks/useProcessingEnvironment";

export default function ProcessingPage() {
  const generation = useProjectStore((s) => s.project?.activationGeneration);
  return <ProcessingPageContent key={generation} />;
}

function ProcessingPageContent() {
  const discovery = useProcessingSync();
  const project = useProjectStore((s) => s.project);
  const global = useGlobalStore();
  const { systemCores } = useProcessingEnvironment();
  const processingPhase = useProcessingStore((s) => s.processingPhase);
  const snapshot = useProcessingStore((s) => s.snapshot);
  const activeRunId = useProcessingStore((s) => s.activeRunId);
  const previewSubjects = useProcessingStore((s) => s.availableSubjects);
  const reservedRun = snapshot?.runId === activeRunId ? snapshot : null;
  const isPreparing = processingPhase === "preparing";
  const hasActiveRun = ["preparing", "running", "finalizing", "cancelling"].includes(
    processingPhase,
  );
  const showConfig =
    processingPhase === "idle" ||
    processingPhase === "completed" ||
    processingPhase === "failed" ||
    processingPhase === "cancelled" ||
    processingPhase === "interrupted";

  const preflightResult = getProcessingPreflight(
    discovery.subjects ?? [],
    discovery.statuses ?? [],
    systemCores,
    project,
    global,
  );
  const startDisabled = !discovery.verified || preflightResult?.ready !== true;
  const getStartAttempt = () => {
    if (!discovery.verified || !discovery.isCurrent()) return null;
    const subjects = discovery.subjects!;
    const statuses = discovery.statuses!;
    const signature = () => {
      const current = useProjectStore.getState().project;
      const config = current?.uiState.processing?.config;
      const settings = useGlobalStore.getState();
      return JSON.stringify([
        config,
        current?.dataPar,
        current?.mappingState,
        settings.getProfileById(config?.selectedProfileId ?? ""),
        settings.profileValidationState[config?.selectedProfileId ?? ""],
      ]);
    };
    const binding = signature();
    const isCurrent = () =>
      discovery.isCurrent() &&
      signature() === binding &&
      getProcessingPreflight(subjects, statuses, systemCores)?.ready === true;
    return isCurrent() ? { subjects, statuses, isCurrent } : null;
  };
  const activeMessage =
    processingPhase === "running"
      ? ["Processing is running"]
      : processingPhase === "finalizing"
        ? ["Finalizing processing", "Workers have stopped. Waiting for the final status."]
        : processingPhase === "cancelling"
          ? ["Stopping processing"]
          : null;

  return (
    <Stack
      gap="md"
      className={`processing-page${hasActiveRun ? " processing-page--active" : ""}`}
      data-testid="processing-page"
    >
      <HeaderCard
        icon={IconBrain}
        title="Processing"
        subtitle={
          showConfig
            ? "Choose subjects and settings for the next run."
            : "This run uses the settings chosen when it started."
        }
        color="teal"
        dataTestId="processing-header"
        rightSection={
          <Badge
            variant="light"
            color={showConfig ? "gray" : "teal"}
            data-testid="processing-phase-badge"
          >
            {showConfig ? "Configure next run" : processingPhase}
          </Badge>
        }
      />

      <div className="processing-workspace" data-testid="processing-workspace">
        <Paper
          withBorder
          p="md"
          radius="md"
          className="processing-settings"
          data-testid="processing-settings"
        >
          <Stack
            gap="md"
            className={showConfig ? "processing-settings-content--config" : undefined}
            data-testid="processing-settings-content"
          >
            <div data-testid="processing-settings-heading">
              <Text size="xs" c="dimmed" fw={600} data-testid="processing-settings-context">
                {showConfig ? "NEXT RUN" : "CURRENT RUN"}
              </Text>
              <Title order={4} data-testid="processing-settings-title">
                {showConfig ? "Execution settings" : "Run settings"}
              </Title>
            </div>
            {showConfig && <PipelineConfig />}
            {hasActiveRun && reservedRun && (
              <Stack gap="xs" data-testid="processing-reserved-request">
                <Text size="sm" data-testid="processing-reserved-modules">
                  {reservedRun.selectedModules
                    .map((module) =>
                      module === "asl"
                        ? "ASL"
                        : module === "structural"
                          ? "Structural"
                          : "Population",
                    )
                    .join(" + ")}
                  {" · "}
                  {reservedRun.selectedModules.includes("population")
                    ? "Study-level"
                    : reservedRun.selectedSubjectSessions.length > 0
                      ? `${reservedRun.selectedSubjectSessions.length} ${reservedRun.selectedSubjectSessions.length === 1 ? "session" : "sessions"}`
                      : "All eligible sessions"}
                </Text>
                <Text size="sm" data-testid="processing-reserved-workers">
                  {reservedRun.workerCount} worker{reservedRun.workerCount === 1 ? "" : "s"}
                </Text>
                <Divider />
                <Text size="xs" c="dimmed" data-testid="processing-reserved-note">
                  Changes in Parameters take effect on your next run.
                </Text>
              </Stack>
            )}
            {showConfig && (
              <ProcessingStatusAlert result={discovery.verified ? preflightResult : null} />
            )}
            <div className="processing-run-controls" data-testid="processing-run-controls">
              <ControlButtons startDisabled={startDisabled} getStartAttempt={getStartAttempt} />
            </div>
          </Stack>
        </Paper>

        <Stack gap="md" className="processing-main" data-testid="processing-main">
          {showConfig && (
            <>
              {!discovery.verified && (
                <Alert color={discovery.error ? "red" : "blue"} data-testid="processing-discovery">
                  {discovery.error ??
                    (discovery.subjects
                      ? "Checking historical status…"
                      : "Checking subject/session roster…")}
                  {discovery.error && (
                    <Button onClick={discovery.retry} data-testid="processing-discovery-retry">
                      Retry
                    </Button>
                  )}
                </Alert>
              )}
              {discovery.subjects?.length === 0 && !discovery.error && (
                <Text data-testid="processing-empty-roster">No subject/sessions found.</Text>
              )}
              {discovery.subjects === null && previewSubjects.length > 0 && (
                <Text data-testid="processing-roster-preview">
                  Unverified preview — waiting for a fresh roster.
                </Text>
              )}
              <SubjectSelection
                availableSubjects={discovery.subjects ?? previewSubjects}
                subjectStatuses={discovery.statuses ?? []}
                selectionDisabled={discovery.subjects === null}
                historyState={
                  discovery.statuses !== null
                    ? "ready"
                    : discovery.error
                      ? "unavailable"
                      : "checking"
                }
                inventory={discovery}
              />
            </>
          )}
          {isPreparing && <PreparingTransition />}
          {activeMessage && (
            <Alert
              color="blue"
              icon={<IconInfoCircle size={18} />}
              title={activeMessage[0]}
              data-testid="processing-live-status"
            >
              {activeMessage[1] ?? null}
            </Alert>
          )}
          {hasActiveRun && <ExecutionDashboard />}
        </Stack>
      </div>

      {showConfig && (
        <PopulationSection
          availableSubjects={discovery.subjects ?? []}
          subjectStatuses={discovery.statuses ?? []}
          logFiles={discovery.logFiles}
          logError={discovery.logError}
          checking={!discovery.verified}
        />
      )}
    </Stack>
  );
}
