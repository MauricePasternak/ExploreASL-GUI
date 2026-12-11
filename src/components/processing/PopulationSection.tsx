import { useCallback, useMemo, useState } from "react";
import { Badge, Button, Card, Checkbox, Group, Stack, Text, Tooltip } from "@mantine/core";
import {
  IconBook,
  IconCheck,
  IconExclamationMark,
  IconLoader,
  IconMinus,
  IconAlertCircle,
} from "@tabler/icons-react";

import { useProcessingStore } from "../../stores/processingStore";
import { useProjectStore } from "../../stores/projectStore";
import type { ProcessingPhase, SubjectModuleStatus } from "../../schemas/processingSchemas";
import { isActiveRunPhase } from "../../lib/runActivity";
import type { LogFileInfo, LogContent } from "../../lib/logViewer";
import { fetchLogContent } from "../../lib/logViewer";
import { ATLAS_DISPLAY_LABELS } from "../../lib/dataParFieldMetadata";
import LogViewerModal from "./LogViewerModal";

function countEligibleSubjects(
  availableSubjects: { subjectSession: string }[],
  subjectStatuses: SubjectModuleStatus[],
): number {
  const structuralComplete = new Set<string>();
  const aslEligible = new Set<string>();
  for (const status of subjectStatuses) {
    if (status.module === "structural" && status.status === "complete") {
      structuralComplete.add(status.subjectSession);
    }
    if (status.module === "asl" && (status.status === "complete" || status.status === "outdated")) {
      aslEligible.add(status.subjectSession);
    }
  }
  const eligible = new Set<string>();
  for (const subj of availableSubjects) {
    if (structuralComplete.has(subj.subjectSession) && aslEligible.has(subj.subjectSession)) {
      eligible.add(subj.subjectSession);
    }
  }
  return eligible.size;
}

type PopulationDisplayStatus = "complete" | "incomplete" | "pending" | "outdated";

function PopulationStatusIcon({
  status,
  processingPhase,
}: {
  status: PopulationDisplayStatus;
  processingPhase: ProcessingPhase;
}) {
  switch (status) {
    case "complete":
      return (
        <Tooltip label="Complete">
          <IconCheck
            size={18}
            color="var(--mantine-color-teal-6)"
            data-testid="population-status-complete"
          />
        </Tooltip>
      );
    case "incomplete":
      if (isActiveRunPhase(processingPhase)) {
        return (
          <Tooltip label="In progress">
            <IconLoader
              size={18}
              color="var(--mantine-color-orange-6)"
              data-testid="population-status-incomplete"
            />
          </Tooltip>
        );
      }
      return (
        <Tooltip label="Incomplete">
          <IconExclamationMark
            size={18}
            color="var(--mantine-color-red-6)"
            data-testid="population-status-incomplete-stalled"
          />
        </Tooltip>
      );
    case "pending":
      return (
        <Tooltip label="Pending">
          <IconMinus
            size={18}
            color="var(--mantine-color-gray-5)"
            data-testid="population-status-pending"
          />
        </Tooltip>
      );
    case "outdated":
      return (
        <Tooltip label="Outdated (subject data completed more recently)">
          <IconAlertCircle
            size={18}
            color="var(--mantine-color-orange-6)"
            data-testid="population-status-outdated"
          />
        </Tooltip>
      );
  }
}

export default function PopulationSection({
  availableSubjects,
  subjectStatuses,
  logFiles,
  checking = false,
  logError = false,
}: {
  availableSubjects: { subjectSession: string }[];
  subjectStatuses: SubjectModuleStatus[];
  logFiles: LogFileInfo[] | null;
  checking?: boolean;
  logError?: boolean;
}) {
  const config = useProjectStore((s) => s.project?.uiState.processing?.config);
  const setConfig = useProcessingStore((s) => s.setConfig);
  const processingPhase = useProcessingStore((s) => s.processingPhase);
  const projectRoot = useProjectStore((s) => s.project?.projectMeta.rootPath);
  const atlases = useProjectStore((state) => state.project?.dataPar.Atlases);

  const populationSelected = config?.modules.includes("population") ?? false;
  const structuralSelected = config?.modules.includes("structural") ?? false;
  const aslSelected = config?.modules.includes("asl") ?? false;
  const subjectModuleSelected = structuralSelected || aslSelected;

  const eligibleCount = useMemo(
    () => countEligibleSubjects(availableSubjects, subjectStatuses),
    [availableSubjects, subjectStatuses],
  );

  const totalCount = availableSubjects.length;
  const hasEligible = eligibleCount > 0;

  const checkboxDisabled = checking || subjectModuleSelected || !hasEligible;

  const popDisplayStatus: PopulationDisplayStatus = useMemo(() => {
    const entry = subjectStatuses.find((s) => s.module === "population");
    if (!entry) return "pending";
    if (entry.status === "complete") return "complete";
    if (entry.status === "incomplete") return "incomplete";
    if (entry.status === "outdated") return "outdated";
    return "pending";
  }, [subjectStatuses]);

  const tooltipLabel = useMemo(() => {
    const parts: string[] = [];
    if (subjectModuleSelected) {
      parts.push(
        "Population must run independently. Deselect Structural and ASL modules to enable.",
      );
    }
    if (!hasEligible) {
      parts.push("At least one subject/session must have both Structural and ASL complete.");
    }
    return parts.join(" ");
  }, [subjectModuleSelected, hasEligible]);

  const handleToggle = useCallback(() => {
    if (!config || checkboxDisabled) return;
    void setConfig((current) => ({
      ...current!,
      modules: current!.modules.includes("population") ? [] : ["population"],
    })).catch(() => undefined);
  }, [config, setConfig, checkboxDisabled]);

  // Log viewing logic
  const logs = useMemo(
    () => (logFiles ?? []).filter((file) => file.module === "population"),
    [logFiles],
  );
  const [modalOpened, setModalOpened] = useState(false);
  const [modalContent, setModalContent] = useState<LogContent | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const hasLog = logs.length > 0;
  const hasError = logs.some((l) => l.hasError);

  const handleViewLog = useCallback(async () => {
    console.log("[PopulationSection] Viewing population logs");
    if (!projectRoot || !hasLog) return;
    setModalOpened(true);
    setModalLoading(true);
    setModalError(null);
    try {
      const content = await fetchLogContent(projectRoot, "", "population");
      setModalContent(content);
    } catch {
      setModalError("Failed to load population log content");
      setModalContent(null);
    } finally {
      setModalLoading(false);
    }
  }, [projectRoot, hasLog]);

  const handleCloseModal = useCallback(() => {
    setModalOpened(false);
    setModalContent(null);
    setModalLoading(false);
    setModalError(null);
  }, []);

  const runErrorMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const f of logs) {
      map[f.filename] = f.hasError;
    }
    return map;
  }, [logs]);

  return (
    <Card withBorder p="md" className="processing-population" data-testid="population-section">
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" gap="md" data-testid="population-content">
          <Stack gap={4} className="processing-population-summary" data-testid="population-summary">
            <Group gap="xs" align="center" data-testid="population-heading">
              <Text fw={600} size="sm">
                Population analysis
              </Text>
              <Badge size="xs" variant="light" color="gray">
                Study-level · separate run
              </Badge>
              <Group gap={4} align="center" data-testid="population-status-row">
                <Text size="xs">Status:</Text>
                {checking ? (
                  <Text size="xs" data-testid="population-status-checking">
                    Unverified
                  </Text>
                ) : (
                  <PopulationStatusIcon
                    status={popDisplayStatus}
                    processingPhase={processingPhase}
                  />
                )}
              </Group>
            </Group>

            <Text size="sm" data-testid="population-eligibility">
              {checking
                ? "Eligibility unverified"
                : `${eligibleCount} of ${totalCount} sessions ready (Structural and ASL complete)`}
            </Text>
          </Stack>

          <Stack gap="xs" className="processing-population-option" data-testid="population-option">
            <Tooltip label={tooltipLabel} disabled={!tooltipLabel} withinPortal>
              <div>
                <Checkbox
                  label="Enable population analysis"
                  checked={populationSelected}
                  onChange={handleToggle}
                  disabled={checkboxDisabled}
                  aria-describedby={tooltipLabel ? "population-disabled-reason" : undefined}
                  data-testid="population-checkbox"
                />
              </div>
            </Tooltip>
            {tooltipLabel && (
              <Text
                size="xs"
                c="dimmed"
                id="population-disabled-reason"
                data-testid="population-disabled-reason"
              >
                {tooltipLabel}
              </Text>
            )}
          </Stack>
        </Group>

        <Group gap="xs" align="center">
          <Text size="xs" c="dimmed">
            Atlases:
          </Text>
          {atlases && atlases.length > 0 ? (
            atlases.map((atlas) => (
              <Badge
                key={atlas}
                size="xs"
                variant="light"
                color="blue"
                data-testid="population-atlas-badge"
              >
                {ATLAS_DISPLAY_LABELS[atlas] ?? atlas}
              </Badge>
            ))
          ) : (
            <Text size="xs" c="dimmed" data-testid="population-atlas-recap">
              No atlases configured
            </Text>
          )}
          <Text size="xs" c="dimmed">
            — Configured in Parameters
          </Text>
          {logFiles === null ? (
            <Text size="xs" c="dimmed" data-testid="population-logs-checking">
              {logError ? "Logs unavailable" : "Checking logs…"}
            </Text>
          ) : !hasLog ? (
            <Text size="xs" c="dimmed" data-testid="population-no-logs">
              No Logs
            </Text>
          ) : (
            <Button
              size="xs"
              mih={32}
              color={hasError ? "red" : "teal"}
              variant="outline"
              leftSection={<IconBook size={14} />}
              onClick={handleViewLog}
              data-testid={hasError ? "population-error-btn" : "population-log-btn"}
            >
              {hasError ? "View Errors" : "View Logs"}
            </Button>
          )}
        </Group>
      </Stack>

      <LogViewerModal
        opened={modalOpened}
        onClose={handleCloseModal}
        logContent={modalContent}
        module="population"
        subjectSession=""
        loading={modalLoading}
        error={modalError}
        runErrorMap={runErrorMap}
      />
    </Card>
  );
}
