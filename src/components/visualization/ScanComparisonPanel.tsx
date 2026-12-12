import {
  Box,
  Button,
  Checkbox,
  Group,
  NativeSelect,
  Select,
  Stack,
  Text,
  type OptionsFilter,
} from "@mantine/core";
import type { Niivue } from "@niivue/niivue";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  useVisualizationStore,
  visualizationSettings,
  type CompanionMode,
} from "../../stores/visualizationStore";
import { useProjectStore } from "../../stores/projectStore";
import { useProcessingStore } from "../../stores/processingStore";
import { captureProjectLease, isCurrentProjectLease } from "../../lib/projectLifecycle";
import { resolvePairScan } from "../../lib/visitPairReview";
import VisitPairReviewDialog, { type PairReviewEntry } from "../manifest/VisitPairReviewDialog";
import { filterChartPoints, formatScanLabel } from "../../lib/tsvUtils";
import { comboboxTestIds } from "../common/comboboxTestIds";
import NiftiViewer, { type CbfWindow } from "./NiftiViewer";

const filterScans: OptionsFilter = ({ options, search, limit }) => {
  const terms = search.toLowerCase().trim().split(/\s+/);
  const matches = [];
  for (const option of options) {
    if (!("label" in option)) continue;
    const label = option.label.toLowerCase();
    if (terms.every((term) => label.includes(term))) matches.push(option);
    if (matches.length === limit) break;
  }
  return matches;
};

export default function ScanComparisonPanel() {
  const selectedId = useVisualizationStore((s) => s.selectedPointId);
  const selectPoint = useVisualizationStore((s) => s.selectPoint);
  const points = useVisualizationStore((s) => s.chartData);
  const pinned = useVisualizationStore((s) => s.pinnedScan);
  const mode = useVisualizationStore((s) => s.companionMode);
  const linked = useVisualizationStore((s) => s.linkNavigation);
  const shared = useVisualizationStore((s) => s.shareCbfWindow);
  const inspection = useVisualizationStore((s) => s.inspection);
  const project = useProjectStore((s) => s.project);
  const inventory = useProcessingStore((s) => s.availableSubjects);
  const [pairEntry, setPairEntry] = useState<PairReviewEntry | null>(null);
  useEffect(() => {
    let active = true;
    const lease = captureProjectLease();
    void Promise.resolve().then(async () => {
      const current = () => active && (!lease || isCurrentProjectLease(lease));
      if (!current()) return;
      try {
        await useProcessingStore.getState().scanAvailableSubjects(current);
      } catch {
        // An unresolved inventory cannot enable a new comparison.
      }
    });
    return () => {
      active = false;
    };
  }, [project?.activationGeneration]);
  const { axisAssignment, qcbfSource, columnTypes, domainFilters } = visualizationSettings(project);
  const visiblePoints = useMemo(
    () => filterChartPoints(points, domainFilters),
    [points, domainFilters],
  );
  const primary = visiblePoints.find((p) => p.id === selectedId) ?? null;
  const selectedEndpoint = resolvePairScan(inventory, primary);
  const yType = axisAssignment.y
    ? (columnTypes[axisAssignment.y] ??
      inspection?.columns.find((column) => column.name === axisAssignment.y)?.inferredType)
    : null;
  const scanOptions = useMemo(() => {
    if (!axisAssignment.x || yType !== "continuous") return [];
    return Array.from(
      new Map(
        visiblePoints.map((point) => [
          point.id,
          { value: point.id, label: formatScanLabel(point) },
        ]),
      ).values(),
    );
  }, [axisAssignment.x, yType, visiblePoints]);
  const companion = mode === "pinned" ? pinned : mode === "structural" ? primary : null;
  const viewers = useRef<{ primary: Niivue | null; companion: Niivue | null }>({
    primary: null,
    companion: null,
  });
  const [loaded, setLoaded] = useState({ primary: false, companion: false });
  const [limits, setLimits] = useState<CbfWindow | null>(null);
  const primaryKey = JSON.stringify([primary?.participantId, primary?.run]);
  const companionKey = JSON.stringify([
    mode,
    companion?.participantId,
    mode === "pinned" ? companion?.run : null,
  ]);
  const [requests, setRequests] = useState({ primary: primaryKey, companion: companionKey });
  if (requests.primary !== primaryKey || requests.companion !== companionKey) {
    setRequests({ primary: primaryKey, companion: companionKey });
    setLoaded({
      primary: requests.primary === primaryKey && loaded.primary,
      companion: requests.companion === companionKey && loaded.companion,
    });
  }

  const onDisconnect = useCallback((pane: "primary" | "companion") => {
    const pair = viewers.current;
    pair.primary?.broadcastTo([]);
    pair.companion?.broadcastTo([]);
    pair[pane] = null;
  }, []);

  const onReady = useCallback(
    (pane: "primary" | "companion", viewer: Niivue | null) => {
      onDisconnect(pane);
      const pair = viewers.current;
      pair[pane] = viewer;
      setLoaded({ primary: !!pair.primary, companion: !!pair.companion });
    },
    [onDisconnect],
  );

  useEffect(() => {
    const { primary: a, companion: b } = viewers.current;
    if (!loaded.primary || !loaded.companion || !a || !b || !linked) return;
    a.doSync2d(b);
    b.drawScene();
    b.onLocationChange(undefined);
    a.broadcastTo(b, { "2d": true, "3d": false });
    b.broadcastTo(a, { "2d": true, "3d": false });
    return () => {
      a.broadcastTo([]);
      b.broadcastTo([]);
    };
  }, [loaded, linked, mode]);

  const onWindowChange = useCallback((next: CbfWindow) => {
    const state = useVisualizationStore.getState();
    if (state.shareCbfWindow && state.companionMode === "pinned")
      setLimits((old) => (old?.[0] === next[0] && old[1] === next[1] ? old : next));
  }, []);

  const motion = inspection?.columns.find(
    (c) =>
      c.source === "qcbf" &&
      c.originalName === "MeanMotion" &&
      (columnTypes[c.name] ?? c.inferredType) !== "excluded",
  );
  function measurement(column: string | null, value: number | string | undefined) {
    const metadata = inspection?.columns.find((c) => c.name === column);
    return `${column ?? "—"}: ${value ?? "—"}${metadata?.units ? ` ${metadata.units}` : ""}${metadata ? ` (${metadata.source})` : ""}`;
  }

  return (
    <Stack data-testid="scan-comparison-panel" className="dataviz-comparison" gap="xs">
      <Group gap="xs" wrap="nowrap" data-testid="find-scan-row">
        <Text
          component="label"
          htmlFor="visualization-find-scan"
          size="sm"
          fw={600}
          flex="none"
          data-testid="find-scan-label"
        >
          Find a scan
        </Text>
        <Select
          id="visualization-find-scan"
          aria-label="Find a scan"
          size="sm"
          flex={1}
          miw={0}
          placeholder={
            scanOptions.length ? "Search by subject, session, or run" : "No scans plotted"
          }
          data={scanOptions}
          value={scanOptions.length ? (primary?.id ?? null) : null}
          onChange={selectPoint}
          searchable
          allowDeselect={false}
          disabled={scanOptions.length === 0}
          filter={filterScans}
          limit={50}
          nothingFoundMessage="No matching scans"
          {...comboboxTestIds("find-scan")}
        />
      </Group>
      <Group data-testid="comparison-controls" gap="sm" justify="space-between" align="flex-end">
        <Group data-testid="comparison-mode-controls" gap="xs" align="flex-end">
          <Text
            component="label"
            htmlFor="comparison-companion-mode"
            size="xs"
            fw={500}
            pb={6}
            data-testid="companion-mode-label"
          >
            Companion
          </Text>
          <NativeSelect
            data-testid="companion-mode"
            id="comparison-companion-mode"
            aria-label="Companion"
            size="xs"
            w={140}
            value={mode}
            onChange={(event) =>
              useVisualizationStore.getState().setCompanionMode(event.target.value as CompanionMode)
            }
          >
            <option value="off">Off</option>
            <option value="structural">Structural</option>
            <option value="pinned" disabled={!pinned}>
              Pinned
            </option>
          </NativeSelect>
          <Button
            data-testid="pin-current"
            size="xs"
            disabled={!primary}
            onClick={() => {
              if (primary) {
                setLimits(null);
                useVisualizationStore.getState().pinScan(primary);
              }
            }}
          >
            Pin current
          </Button>
          <Button
            data-testid="unpin"
            size="xs"
            variant="default"
            disabled={!pinned}
            onClick={() => {
              setLimits(null);
              useVisualizationStore.getState().unpinScan();
            }}
          >
            Unpin
          </Button>
          <Button
            data-testid="chart-compare-visits"
            size="xs"
            variant="light"
            disabled={!selectedEndpoint}
            onClick={() => {
              if (!selectedEndpoint || !project) return;
              const pinnedEndpoint = resolvePairScan(inventory, pinned);
              const selectedVisit = inventory.find(
                (visit) => visit.subjectSession === selectedEndpoint.subjectSession,
              );
              const pinnedVisit = inventory.find(
                (visit) => visit.subjectSession === pinnedEndpoint?.subjectSession,
              );
              const validPin =
                pinnedEndpoint &&
                pinnedVisit?.subject === selectedVisit?.subject &&
                pinnedVisit?.session !== selectedVisit?.session;
              setPairEntry({
                origin: "Visualization",
                generation: project.activationGeneration,
                reference: validPin ? pinnedEndpoint : selectedEndpoint,
                ...(validPin ? { compared: selectedEndpoint } : {}),
              });
            }}
          >
            Compare visits…
          </Button>
        </Group>
        <Group data-testid="comparison-link-controls" gap="sm" pb={6}>
          <Checkbox
            data-testid="link-navigation"
            label="Link navigation"
            size="xs"
            checked={linked}
            onChange={(event) =>
              useVisualizationStore.getState().setLinkNavigation(event.currentTarget.checked)
            }
          />
          <Checkbox
            data-testid="share-cbf-window"
            label="Share CBF window"
            size="xs"
            disabled={mode !== "pinned" || !loaded.primary || !loaded.companion}
            checked={shared && mode === "pinned"}
            onChange={(event) => {
              const image = viewers.current.companion?.volumes[0];
              const enabled = event.currentTarget.checked;
              if (
                enabled &&
                image &&
                Number.isFinite(image.cal_min) &&
                Number.isFinite(image.cal_max)
              )
                setLimits([image.cal_min!, image.cal_max!]);
              else setLimits(null);
              useVisualizationStore.getState().setShareCbfWindow(enabled);
            }}
          />
        </Group>
      </Group>
      {pinned && mode !== "pinned" && (
        <Text size="xs" data-testid="pinned-identity">
          Pinned: {pinned.subject || pinned.participantId} | Session: {pinned.session} | Run:{" "}
          {pinned.run}
        </Text>
      )}
      {primary && (
        <Box data-testid="scan-measurements" className="dataviz-measurements">
          <Text size="xs" data-testid="measurement-x">
            X — {measurement(axisAssignment.x, primary.x)}
          </Text>
          <Text size="xs" data-testid="measurement-y">
            Y — {measurement(axisAssignment.y, primary.y)}
          </Text>
          <Text size="xs" data-testid="measurement-motion">
            Mean motion:{" "}
            {motion && primary.meanMotion !== undefined
              ? `${primary.meanMotion} ${motion.units}`
              : "—"}
          </Text>
          <Text
            size="xs"
            c="dimmed"
            className="dataviz-measurement-wide"
            data-testid="measurement-source"
          >
            Source: {qcbfSource?.relativePath.split(/[\\/]/).pop() ?? "—"}
          </Text>
        </Box>
      )}
      <Box data-testid="comparison-panes" className="dataviz-panes" data-companion={mode !== "off"}>
        <NiftiViewer
          pane="primary"
          modality="qCBF"
          scan={primary}
          onReady={onReady}
          onDisconnect={onDisconnect}
          onWindowChange={onWindowChange}
          windowLimits={shared && mode === "pinned" ? limits : null}
          showCrosshairReadout={mode === "pinned"}
        />
        {mode !== "off" && (
          <NiftiViewer
            pane="companion"
            modality={mode === "structural" ? "rT1" : "qCBF"}
            scan={companion}
            onReady={onReady}
            onDisconnect={onDisconnect}
            onWindowChange={onWindowChange}
            windowLimits={shared && mode === "pinned" ? limits : null}
            showCrosshairReadout={mode === "pinned"}
          />
        )}
      </Box>
      <Text size="xs" c="dimmed" data-testid="comparison-help">
        Click / scroll slices; drag 3D to rotate. Linked crosshair and 2D pan/zoom use world
        coordinates; 3D rotation stays independent. Structural uses grayscale and its own intensity
        window.
      </Text>
      <VisitPairReviewDialog
        entry={pairEntry}
        inventory={inventory}
        onClose={() => setPairEntry(null)}
      />
    </Stack>
  );
}
