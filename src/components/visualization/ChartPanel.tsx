import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { Button, Popover, Stack, Text } from "@mantine/core";
import { useMantineColorScheme } from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { ResponsiveScatterPlotCanvas, type ScatterPlotCustomCanvasLayer } from "@nivo/scatterplot";
import { ResponsiveSwarmPlotCanvas } from "@nivo/swarmplot";

import {
  useVisualizationStore,
  visualizationSettings,
  type ChartPoint,
} from "../../stores/visualizationStore";
import { useProjectStore } from "../../stores/projectStore";
import { captureProjectLease, isCurrentProjectLease } from "../../lib/projectLifecycle";
import {
  filterChartPoints,
  formatScanLabel,
  transformToChartData,
  translateColumnName,
} from "../../lib/tsvUtils";
import { OKABE_ITO } from "../../lib/okabeIto";
import { buildNivoTheme } from "../../lib/nivoTheme";
import { commands, unwrap } from "../../lib/ipc";

interface NivoNode {
  data?: RenderPoint;
  id?: string;
}

type RenderPoint = ChartPoint & { originalX?: ChartPoint["x"] };

type PlottedNode = {
  index: number;
  x: number;
  y: number;
  size: number;
  color: string;
  data: ChartPoint;
};
type PointPicker = {
  left: number;
  top: number;
  candidates: ChartPoint[];
  points: ChartPoint[];
  context: string;
};

const POINT_HIT_SLOP = 3; // CSS pixels beyond the marker edge

function computeLinearScaleBounds(
  values: number[],
  filterMin: number | null,
  filterMax: number | null,
  paddingPercent = 0.05,
) {
  if (values.length === 0) {
    return {
      min: filterMin !== null ? filterMin : ("auto" as const),
      max: filterMax !== null ? filterMax : ("auto" as const),
    };
  }

  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const range = maxVal - minVal;

  if (range === 0) {
    const pad = minVal === 0 ? 1 : Math.abs(minVal) * 0.1;
    return {
      min: filterMin !== null ? filterMin : minVal - pad,
      max: filterMax !== null ? filterMax : minVal + pad,
    };
  }

  const pad = range * paddingPercent;
  return {
    min: filterMin !== null ? filterMin : minVal - pad,
    max: filterMax !== null ? filterMax : maxVal + pad,
  };
}

export default function ChartPanel() {
  const axisAssignment = useProjectStore((s) => visualizationSettings(s.project).axisAssignment);
  const connectBy = useProjectStore((s) => visualizationSettings(s.project).connectBy);
  const setConnectBy = useVisualizationStore((s) => s.setConnectBy);
  const columnTypes = useProjectStore((s) => visualizationSettings(s.project).columnTypes);
  const levelOrderings = useProjectStore((s) => visualizationSettings(s.project).levelOrderings);
  const inspection = useVisualizationStore((s) => s.inspection);
  const pinnedScan = useVisualizationStore((s) => s.pinnedScan);
  const selectedPointId = useVisualizationStore((s) => s.selectedPointId);
  const qcbfSource = useProjectStore((s) => visualizationSettings(s.project).qcbfSource);
  const chartData = useVisualizationStore((s) => s.chartData);
  const setChartData = useVisualizationStore((s) => s.setChartData);
  const selectPoint = useVisualizationStore((s) => s.selectPoint);
  const setExclusionCount = useVisualizationStore((s) => s.setExclusionCount);
  const domainFilters = useProjectStore((s) => visualizationSettings(s.project).domainFilters);
  const exclusionCount = useVisualizationStore((s) => s.exclusionCount);

  // New settings
  const pointSize = useProjectStore((s) => visualizationSettings(s.project).pointSize);
  const swarmSpacing = useProjectStore((s) => visualizationSettings(s.project).swarmSpacing);
  const chartOpacity = useProjectStore((s) => visualizationSettings(s.project).chartOpacity);
  const showGridX = useProjectStore((s) => visualizationSettings(s.project).showGridX);
  const showGridY = useProjectStore((s) => visualizationSettings(s.project).showGridY);
  const showRightAxis = useProjectStore((s) => visualizationSettings(s.project).showRightAxis);
  const showSelectedPointIndicator = useProjectStore(
    (s) => visualizationSettings(s.project).showSelectedPointIndicator,
  );
  const showPinnedPointIndicator = useProjectStore(
    (s) => visualizationSettings(s.project).showPinnedPointIndicator,
  );

  const xTickSize = useProjectStore((s) => visualizationSettings(s.project).xTickSize);
  const xTickPadding = useProjectStore((s) => visualizationSettings(s.project).xTickPadding);
  const xTickRotation = useProjectStore((s) => visualizationSettings(s.project).xTickRotation);
  const xLegendOverride = useProjectStore((s) => visualizationSettings(s.project).xLegendOverride);
  const xLegendOffset = useProjectStore((s) => visualizationSettings(s.project).xLegendOffset);

  const yTickSize = useProjectStore((s) => visualizationSettings(s.project).yTickSize);
  const yTickPadding = useProjectStore((s) => visualizationSettings(s.project).yTickPadding);
  const yTickRotation = useProjectStore((s) => visualizationSettings(s.project).yTickRotation);
  const yLegendOverride = useProjectStore((s) => visualizationSettings(s.project).yLegendOverride);
  const yLegendOffset = useProjectStore((s) => visualizationSettings(s.project).yLegendOffset);

  const project = useProjectStore((s) => s.project);
  const { colorScheme } = useMantineColorScheme();
  const { ref: chartContainerRef, width: chartWidth } = useElementSize();
  const [pendingPick, setPendingPick] = useState<PointPicker | null>(null);

  const hexToRgba = (hex: string, alpha: number) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };

  const xCol = axisAssignment.x;
  const yCol = axisAssignment.y;
  const colorByCol = axisAssignment.colorBy;

  const xType = xCol
    ? (columnTypes[xCol] ?? inspection?.columns.find((c) => c.name === xCol)?.inferredType)
    : null;
  const yType = yCol
    ? (columnTypes[yCol] ?? inspection?.columns.find((c) => c.name === yCol)?.inferredType)
    : null;

  const automaticScatter = xType === "continuous" && yType === "continuous";
  const isUnsupported = yType !== "continuous" && yType !== null;
  const connectionMetadata = inspection?.columns.find((c) => c.name === connectBy);
  const connectionType = connectionMetadata
    ? (columnTypes[connectionMetadata.name] ?? connectionMetadata.inferredType)
    : null;
  const availableConnection =
    connectionMetadata && connectionType !== "excluded" ? connectionMetadata.name : null;
  const timePointX =
    xType === "ordinal" &&
    inspection?.columns.some(
      (c) => c.name === xCol && c.source === "qcbf" && c.originalName === "LongitudinalTimePoint",
    );
  const subjectMetadata = inspection?.columns.find(
    (c) =>
      c.source === "qcbf" &&
      c.originalName === "subject" &&
      c.isIdentifier &&
      ["nominal", "ordinal"].includes(columnTypes[c.name] ?? c.inferredType),
  );
  const suggestedSubject =
    !connectBy && timePointX && yType === "continuous" ? subjectMetadata?.name : undefined;
  const connectionColumn = availableConnection ?? suggestedSubject ?? null;
  const [loadedConnectionKey, setLoadedConnectionKey] = useState<string | null>(null);

  const projectRoot = project?.projectMeta.rootPath;
  const fileSourceHash = qcbfSource?.fileHash;
  const columnTypesSerialized = JSON.stringify(columnTypes);
  const motionColumn = inspection?.columns.find(
    (c) =>
      c.source === "qcbf" &&
      c.originalName === "MeanMotion" &&
      (columnTypes[c.name] ?? c.inferredType) !== "excluded",
  )?.name;
  const connectionKey = JSON.stringify([
    projectRoot,
    fileSourceHash,
    inspection?.qcbfHash,
    inspection?.externalHash,
    xCol,
    yCol,
    colorByCol,
    motionColumn,
    connectionColumn,
    columnTypesSerialized,
  ]);

  useEffect(() => {
    const lease = captureProjectLease();
    let active = true;
    async function loadData() {
      if (!projectRoot || !xCol || !yCol) return;
      // Reopening a saved chart restores the axes before its data is loaded.
      if (fileSourceHash && inspection?.qcbfHash !== fileSourceHash) return;
      const columnsToFetch = [xCol, yCol];
      if (colorByCol && !columnsToFetch.includes(colorByCol)) columnsToFetch.push(colorByCol);
      if (motionColumn && !columnsToFetch.includes(motionColumn)) columnsToFetch.push(motionColumn);
      if (
        connectionColumn &&
        !["participant_id", "subject", "session", "run", ...columnsToFetch].includes(
          connectionColumn,
        )
      )
        columnsToFetch.push(connectionColumn);
      try {
        console.log("[ChartPanel] loading columns:", columnsToFetch);
        const rows = await unwrap(commands.readDataColumns(projectRoot, columnsToFetch));
        if (!active || (lease && !isCurrentProjectLease(lease))) return;
        const { points, excluded } = transformToChartData(
          rows,
          xCol,
          yCol,
          colorByCol,
          columnTypes,
          motionColumn,
          connectionColumn,
        );
        console.log(
          `[ChartPanel] successfully loaded ${points.length} points (excluded ${excluded})`,
        );
        setChartData(points);
        setLoadedConnectionKey(connectionKey);
        setExclusionCount({ plotted: points.length, excluded });
      } catch (err) {
        if (!active || (lease && !isCurrentProjectLease(lease))) return;
        console.error("[ChartPanel] Failed to load chart data:", err);
      }
    }
    void loadData();
    return () => {
      active = false;
    };
    // oxlint-disable-next-line react/exhaustive-deps
  }, [
    xCol,
    yCol,
    colorByCol,
    fileSourceHash,
    columnTypesSerialized,
    projectRoot,
    setChartData,
    setExclusionCount,
    motionColumn,
    connectionColumn,
    connectionKey,
  ]);

  const filteredData = useMemo(
    () => filterChartPoints(chartData, domainFilters),
    [chartData, domainFilters],
  );
  const picker =
    pendingPick?.points === filteredData && pendingPick.context === connectionKey
      ? pendingPick
      : null;

  const swarmGroups = useMemo(() => {
    if (!xCol || automaticScatter) return [];
    const present = new Set(filteredData.map((p) => p.x as string));
    const levels =
      levelOrderings[xCol] ?? inspection?.columns.find((c) => c.name === xCol)?.levels ?? [];
    const encountered = chartData.map((p) => p.x as string);
    return Array.from(new Set([...levels, ...encountered])).filter((level) => present.has(level));
  }, [chartData, filteredData, xCol, automaticScatter, levelOrderings, inspection]);

  const connections = useMemo(() => {
    const groups = new Map<string, ChartPoint[]>();
    if (loadedConnectionKey === connectionKey && connectionColumn) {
      for (const point of filteredData) {
        if (point.connectionValue !== undefined) {
          const group = groups.get(point.connectionValue) ?? [];
          group.push(point);
          groups.set(point.connectionValue, group);
        }
      }
    }
    const eligible = new Set<string>();
    let ambiguous = 0;
    for (const [value, points] of groups) {
      if (new Set(points.map((p) => p.x)).size !== points.length) ambiguous++;
      else if (points.length >= 2) eligible.add(value);
    }
    return { eligible, ambiguous };
  }, [filteredData, loadedConnectionKey, connectionKey, connectionColumn]);
  const connected =
    !!availableConnection &&
    yType === "continuous" &&
    (xType === "ordinal" || xType === "continuous") &&
    connections.eligible.size > 0;
  const connectedOrdinal = connected && xType === "ordinal";
  const isScatter = automaticScatter || connected;
  const renderData: RenderPoint[] = connectedOrdinal
    ? filteredData.map((point) => ({
        ...point,
        originalX: point.x,
        x: swarmGroups.indexOf(String(point.x)),
      }))
    : filteredData;

  const drawConnections: ScatterPlotCustomCanvasLayer<RenderPoint> = (ctx, { nodes }) => {
    ctx.save();
    ctx.strokeStyle = colorScheme === "dark" ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.3)";
    ctx.lineWidth = 1;
    const groups = new Map<string, typeof nodes>();
    for (const node of nodes) {
      const value = node.data.connectionValue;
      if (value !== undefined && connections.eligible.has(value)) {
        const group = groups.get(value) ?? [];
        group.push(node);
        groups.set(value, group);
      }
    }
    for (const group of groups.values()) {
      group.sort((a, b) => Number(a.data.x) - Number(b.data.x));
      ctx.beginPath();
      group.forEach((node, index) => {
        if (index === 0) ctx.moveTo(node.x, node.y);
        else ctx.lineTo(node.x, node.y);
      });
      ctx.stroke();
    }
    ctx.restore();
  };

  const colorByValues = useMemo(() => {
    if (!colorByCol) return [];
    const levels =
      levelOrderings[colorByCol] ??
      inspection?.columns.find((c) => c.name === colorByCol)?.levels ??
      [];
    const encountered = chartData.map((p) => p.colorBy).filter((value) => value !== undefined);
    return Array.from(new Set([...levels, ...encountered]));
  }, [chartData, colorByCol, levelOrderings, inspection]);

  const visibleColorByValues = useMemo(() => {
    const present = new Set(filteredData.map((p) => p.colorBy));
    return colorByValues.filter((value) => present.has(value));
  }, [filteredData, colorByValues]);

  const colorMap = useMemo(
    () =>
      Object.fromEntries(
        colorByValues.map((value, idx) => [value, OKABE_ITO[idx % OKABE_ITO.length]]),
      ),
    [colorByValues],
  );

  const nivoTheme = useMemo(() => buildNivoTheme(colorScheme), [colorScheme]);

  const isCompactChart = chartWidth > 0 && chartWidth < 520;
  const chartMargin = useMemo(
    () => ({
      top: 20,
      right: showRightAxis ? 70 : 20,
      bottom: isCompactChart ? 80 : 60,
      left: 70,
    }),
    [isCompactChart, showRightAxis],
  );
  const axisBottomConfig = useMemo(
    () => ({
      legend:
        xLegendOverride !== null && xLegendOverride !== ""
          ? xLegendOverride
          : xCol
            ? translateColumnName(xCol)
            : "",
      legendOffset: xLegendOffset,
      legendPosition: "middle" as const,
      tickSize: xTickSize,
      tickPadding: xTickPadding,
      tickRotation: xTickRotation,
    }),
    [xCol, xLegendOverride, xLegendOffset, xTickSize, xTickPadding, xTickRotation],
  );

  const axisLeftConfig = useMemo(
    () => ({
      legend:
        yLegendOverride !== null && yLegendOverride !== ""
          ? yLegendOverride
          : yCol
            ? translateColumnName(yCol)
            : "",
      legendOffset: yLegendOffset,
      legendPosition: "middle" as const,
      tickSize: yTickSize,
      tickPadding: yTickPadding,
      tickRotation: yTickRotation,
    }),
    [yCol, yLegendOverride, yLegendOffset, yTickSize, yTickPadding, yTickRotation],
  );

  const xScaleConfig = useMemo(() => {
    const xValues = filteredData.map((p) => p.x).filter((x): x is number => typeof x === "number");
    return {
      type: "linear" as const,
      ...computeLinearScaleBounds(xValues, domainFilters.xMin, domainFilters.xMax),
    };
  }, [filteredData, domainFilters.xMin, domainFilters.xMax]);

  const yScaleConfig = useMemo(() => {
    const yValues = filteredData.map((p) => p.y).filter((y): y is number => typeof y === "number");
    return {
      type: "linear" as const,
      ...computeLinearScaleBounds(yValues, domainFilters.yMin, domainFilters.yMax),
    };
  }, [filteredData, domainFilters.yMin, domainFilters.yMax]);

  if (!xCol || !yCol) {
    return (
      <Stack data-testid="chart-panel" align="center" justify="center" mih={440}>
        <Text c="dimmed">
          {!xCol && !yCol
            ? "Select X and Y columns to begin."
            : "Assign both X and Y to render the chart."}
        </Text>
      </Stack>
    );
  }

  if (isUnsupported) {
    return (
      <Stack data-testid="chart-panel" align="center" justify="center" mih={440}>
        <Text c="dimmed">
          Unsupported combination. Use continuous×continuous (scatter) or continuous×categorical
          (swarm).
        </Text>
      </Stack>
    );
  }

  if (filteredData.length === 0) {
    return (
      <Stack data-testid="chart-panel" align="center" justify="center" mih={440}>
        <Text c="dimmed" data-testid="chart-empty-data">
          {chartData.length
            ? "No scans match the current range filters. Adjust or clear them in Visualization Settings."
            : "No plottable data. Selected columns have no valid values."}
        </Text>
      </Stack>
    );
  }

  const nivoData = colorByCol
    ? visibleColorByValues.map((group) => ({
        id: group,
        data: renderData.filter((p) => p.colorBy === group).map((p) => ({ ...p, x: p.x, y: p.y })),
      }))
    : [
        {
          id: "data",
          data: renderData.map((p) => ({ ...p, x: p.x, y: p.y })),
        },
      ];

  // Each render collects the positions Nivo actually draws, including swarm offsets.
  const plottedNodes = new Map<number, PlottedNode>();

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof HTMLCanvasElement)) return;
    const canvas = event.target.getBoundingClientRect();
    const x = event.clientX - canvas.left - chartMargin.left;
    const y = event.clientY - canvas.top - chartMargin.top;
    const hits = new Map<string, { point: ChartPoint; distance: number }>();
    for (const node of plottedNodes.values()) {
      const distance = Math.hypot(node.x - x, node.y - y);
      if (
        distance <= node.size / 2 + POINT_HIT_SLOP &&
        distance < (hits.get(node.data.id)?.distance ?? Infinity)
      ) {
        hits.set(node.data.id, { point: node.data, distance });
      }
    }
    const candidates = [...hits.values()].sort((a, b) => a.distance - b.distance);

    if (candidates.length > 1) {
      const chart = event.currentTarget.getBoundingClientRect();
      setPendingPick({
        left: event.clientX - chart.left,
        top: event.clientY - chart.top,
        candidates: candidates.map(({ point }) => point),
        points: filteredData,
        context: connectionKey,
      });
    } else {
      setPendingPick(null);
      if (candidates[0]) selectPoint(candidates[0].point.id);
    }
  }

  function renderTooltipContent(data: RenderPoint) {
    const subject = data.subject ?? "";
    const session = data.session ?? "";
    const run = data.run ?? "";
    const xVal = data.originalX ?? data.x ?? "";
    const yVal = data.y ?? "";
    const hueVal = data.colorBy ?? "";

    return (
      <div
        style={{
          background: colorScheme === "dark" ? "#2e2e2e" : "#ffffff",
          color: colorScheme === "dark" ? "#ffffff" : "#000000",
          padding: "8px 12px",
          border: "1px solid rgba(128,128,128,0.3)",
          borderRadius: "4px",
          fontSize: "12px",
          lineHeight: "1.4",
          boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
          zIndex: 9999,
          minWidth: "240px",
          pointerEvents: "none",
        }}
      >
        <div>
          <strong>Subject:</strong> {subject}
        </div>
        <div>
          <strong>Session:</strong> {session}
        </div>
        <div>
          <strong>Run:</strong> {run}
        </div>
        <div>
          <strong>X:</strong> {xVal}
        </div>
        <div>
          <strong>Y:</strong> {yVal}
        </div>
        {colorByCol && (
          <div>
            <strong>Hue:</strong> {hueVal}
          </div>
        )}
      </div>
    );
  }

  function renderScatterTooltip({ node }: { node: NivoNode }) {
    return renderTooltipContent(node.data!);
  }

  function renderSwarmTooltip(props: NivoNode) {
    return renderTooltipContent(props.data!);
  }

  function renderNode(ctx: CanvasRenderingContext2D, node: PlottedNode) {
    plottedNodes.set(node.index, node);
    ctx.beginPath();
    ctx.arc(node.x, node.y, node.size / 2, 0, Math.PI * 2);
    ctx.fillStyle = node.color;
    ctx.fill();
    ctx.strokeStyle = colorScheme === "dark" ? "white" : "black";
    ctx.lineWidth = 2;
    if (showSelectedPointIndicator && node.data.id === selectedPointId) {
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.size / 2 + 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (showPinnedPointIndicator && node.data.id === pinnedScan?.id) {
      const halfSize = node.size / 2 + 6;
      ctx.strokeRect(node.x - halfSize, node.y - halfSize, halfSize * 2, halfSize * 2);
    }
  }

  return (
    <Stack data-testid="chart-panel" mih="min-content" gap={0} style={{ overflow: "visible" }}>
      <Text size="xs" c="dimmed" px="sm" py={4}>
        {filteredData.length} points plotted
        {chartData.length !== filteredData.length &&
          ` (${chartData.length - filteredData.length} filtered out by domain filters)`}
        {exclusionCount.excluded > 0 &&
          ` (${exclusionCount.excluded} rows excluded due to missing data)`}
      </Text>
      {connectBy && (
        <Text size="xs" c="dimmed" px="sm" pb={4} data-testid="chart-connection-guidance">
          {connected
            ? connectBy === subjectMetadata?.name && timePointX
              ? "Each line follows one subject across time points."
              : `Each line follows one ${connectBy} group in ${xCol} order.`
            : !availableConnection
              ? `Connections unavailable: ${connectBy} is absent or excluded.`
              : xType !== "ordinal" && xType !== "continuous"
                ? "Connections require ordinal or continuous X."
                : loadedConnectionKey !== connectionKey
                  ? "Loading connection measurements."
                  : "No groups have enough unambiguous measurements to connect."}
          {connections.ambiguous > 0 &&
            ` ${connections.ambiguous} group(s) have multiple measurements at the same X; their connections are omitted.`}
        </Text>
      )}
      {suggestedSubject && connections.eligible.size > 0 && (
        <Text size="xs" px="sm" pb={4} data-testid="chart-connection-suggestion">
          Follow subjects across time points?{" "}
          <Button
            size="compact-xs"
            variant="subtle"
            onClick={() => setConnectBy(suggestedSubject)}
            data-testid="connect-by-subject"
          >
            Connect by Subject
          </Button>
        </Text>
      )}
      {(showSelectedPointIndicator || showPinnedPointIndicator) && (
        <Text size="xs" c="dimmed" px="sm" pb={4} data-testid="chart-indicator-key">
          {showSelectedPointIndicator && "○ Selected"}
          {showSelectedPointIndicator && showPinnedPointIndicator && " · "}
          {showPinnedPointIndicator && "□ Pinned"}
        </Text>
      )}
      <div
        ref={chartContainerRef}
        data-testid="chart-canvas-container"
        onClick={handleClick}
        style={{
          flex: 1,
          minHeight: 440,
          minWidth: 0,
          width: "100%",
          position: "relative",
          overflow: "visible",
        }}
      >
        {isScatter ? (
          <ResponsiveScatterPlotCanvas
            data={nivoData}
            theme={nivoTheme}
            colors={
              colorByCol
                ? visibleColorByValues.map((v) => hexToRgba(colorMap[v], chartOpacity))
                : [hexToRgba(OKABE_ITO[0], chartOpacity)]
            }
            nodeSize={pointSize}
            renderNode={renderNode}
            axisBottom={
              connectedOrdinal
                ? {
                    ...axisBottomConfig,
                    tickValues: swarmGroups.map((_, index) => index),
                    format: (value) => swarmGroups[Number(value)] ?? "",
                  }
                : axisBottomConfig
            }
            axisLeft={axisLeftConfig}
            axisTop={null}
            axisRight={showRightAxis ? {} : null}
            margin={chartMargin}
            useMesh={true}
            tooltip={renderScatterTooltip}
            xScale={
              connectedOrdinal
                ? { type: "linear", min: -0.5, max: swarmGroups.length - 0.5 }
                : xScaleConfig
            }
            layers={
              connected
                ? ["grid", "axes", drawConnections, "nodes", "mesh", "legends", "annotations"]
                : undefined
            }
            yScale={yScaleConfig}
            enableGridX={showGridX}
            enableGridY={showGridY}
          />
        ) : (
          <ResponsiveSwarmPlotCanvas
            data={filteredData.map((p) => ({
              ...p,
              group: p.x as string,
              value: p.y,
            }))}
            groups={swarmGroups}
            theme={nivoTheme}
            colors={(node: NivoNode) => {
              const colorByVal = node.data?.colorBy;
              if (colorByCol && colorByVal && colorMap[colorByVal]) {
                return hexToRgba(colorMap[colorByVal], chartOpacity);
              }
              return hexToRgba(OKABE_ITO[0], chartOpacity);
            }}
            value="value"
            groupBy="group"
            size={pointSize}
            renderCircle={(ctx, { node }) => renderNode(ctx, node)}
            spacing={swarmSpacing}
            axisBottom={axisBottomConfig}
            axisLeft={axisLeftConfig}
            axisTop={null}
            axisRight={showRightAxis ? {} : null}
            margin={chartMargin}
            tooltip={renderSwarmTooltip}
            valueScale={yScaleConfig}
            enableGridX={showGridX}
            enableGridY={showGridY}
          />
        )}
        <Popover
          opened={picker !== null}
          onDismiss={() => setPendingPick(null)}
          position="bottom-start"
          width={280}
          shadow="md"
          trapFocus
          withRoles={false}
        >
          <Popover.Target>
            <span
              aria-hidden
              data-testid="chart-point-picker-anchor"
              style={{
                position: "absolute",
                left: picker?.left ?? 0,
                top: picker?.top ?? 0,
                pointerEvents: "none",
              }}
            />
          </Popover.Target>
          <Popover.Dropdown
            role="dialog"
            aria-label="Choose a point"
            data-testid="chart-point-picker"
          >
            <Text size="sm" fw={600} mb={4} data-testid="chart-point-picker-title">
              Choose a point
            </Text>
            <Stack
              gap={2}
              mah="min(240px, 40vh)"
              style={{ overflowY: "auto" }}
              data-testid="chart-point-picker-options"
            >
              {picker?.candidates.map((point, index) => (
                <Button
                  key={point.id}
                  data-testid={`chart-point-option-${point.id}`}
                  data-autofocus={index === 0 || undefined}
                  variant="subtle"
                  size="compact-sm"
                  justify="flex-start"
                  h="auto"
                  py={4}
                  styles={{
                    label: { whiteSpace: "normal", overflowWrap: "anywhere", textAlign: "left" },
                  }}
                  onClick={() => {
                    setPendingPick(null);
                    selectPoint(point.id);
                  }}
                >
                  {formatScanLabel(point)}
                </Button>
              ))}
            </Stack>
          </Popover.Dropdown>
        </Popover>
      </div>
    </Stack>
  );
}
