import { invoke } from "@tauri-apps/api/core";
import { ResponsiveScatterPlotCanvas } from "@nivo/scatterplot";
import { ResponsiveSwarmPlotCanvas } from "@nivo/swarmplot";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TestMantineProvider as MantineProvider } from "../../test/render";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useVisualizationStore } from "../../stores/visualizationStore";
import ChartPanel from "./ChartPanel";
import { useProjectStore } from "../../stores/projectStore";
import { projectView } from "../../schemas/project";
import { projectFixture } from "../../test/projectFixtures";
import {
  activateProjectLease,
  invalidateProjectLease,
  resetProjectLifecycleForTests,
} from "../../lib/projectLifecycle";

vi.mock("@nivo/scatterplot", () => ({
  ResponsiveScatterPlotCanvas: vi.fn((props: any) => (
    <canvas
      data-testid="scatter-canvas"
      data-xscale={props.xScale ? JSON.stringify(props.xScale) : undefined}
      data-yscale={props.yScale ? JSON.stringify(props.yScale) : undefined}
      data-series={JSON.stringify(props.data.map((series: { id: string }) => series.id))}
      data-colors={JSON.stringify(props.colors)}
    />
  )),
}));
vi.mock("@nivo/swarmplot", () => ({
  ResponsiveSwarmPlotCanvas: vi.fn((props: any) => (
    <canvas
      data-testid="swarm-canvas"
      data-valuescale={props.valueScale ? JSON.stringify(props.valueScale) : undefined}
      data-groups={JSON.stringify(props.groups)}
      data-colors={JSON.stringify(
        props.data.map((point: { colorBy?: string }) => props.colors({ data: point })),
      )}
    />
  )),
}));

function renderComponent(colorScheme: "light" | "dark" = "light") {
  return render(
    <MantineProvider env="test" forceColorScheme={colorScheme}>
      <ChartPanel />
    </MantineProvider>,
  );
}

describe("ChartPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetProjectLifecycleForTests();
    useProjectStore.setState({
      project: projectView(
        projectFixture("same-id", "Test", "/test/project", { uiState: { dataVis: {} } }),
      ),
    });
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      axisAssignment: { x: null, y: null, colorBy: null },
      columnTypes: {},
      qcbfSource: null,
      joinConfig: null,
      domainFilters: { xMin: null, xMax: null, yMin: null, yMax: null },
    });
    useVisualizationStore.setState({
      inspection: null,
      chartData: [],
      selectedPointId: null,
      pinnedScan: null,
    });
  });

  afterEach(() => {
    cleanup();
    resetProjectLifecycleForTests();
  });

  it("discards chart rows loaded for a replaced lifecycle", async () => {
    let resolveRows!: (rows: Record<string, string>[]) => void;
    vi.mocked(invoke).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRows = resolve;
        }),
    );
    activateProjectLease("same-id", "/test/project");
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      axisAssignment: { x: "age", y: "score", colorBy: null },
      columnTypes: { age: "continuous", score: "continuous" },
      qcbfSource: { relativePath: "old.tsv", fileHash: "old" },
    });
    renderComponent();
    expect(invoke).not.toHaveBeenCalled();
    act(() => {
      useVisualizationStore.getState().setInspection({
        columns: [
          {
            name: "age",
            originalName: "age",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
          {
            name: "score",
            originalName: "score",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
        ],
        rowCount: 1,
        qcbfRowCount: 1,
        qcbfHash: "old",
        externalHash: null,
      });
    });
    await waitFor(() => expect(resolveRows).toBeTypeOf("function"));

    invalidateProjectLease();
    activateProjectLease("same-id", "/test/project");
    useVisualizationStore.getState().reset();
    const replacementPoint = {
      id: "replacement",
      x: 1,
      y: 2,
      participantId: "replacement",
      subject: "replacement",
      session: "01",
      run: "01",
    };
    useVisualizationStore.setState({ chartData: [replacementPoint] });
    resolveRows([{ age: "99", score: "99" }]);
    await Promise.resolve();

    expect(useVisualizationStore.getState().chartData).toEqual([replacementPoint]);
  });

  it("connects visible observations in X order without merging ambiguous or missing groups", async () => {
    const project = useProjectStore.getState().project!;
    Object.assign(project.uiState.dataVis!, {
      axisAssignment: { x: "visit", y: "score", colorBy: "site" },
      columnTypes: { visit: "ordinal", score: "continuous", site: "nominal", code: "continuous" },
      connectBy: "code",
      levelOrderings: { visit: ["1", "2", "10"] },
    });
    useVisualizationStore.setState({
      inspection: {
        columns: ["code"].map((name) => ({
          name,
          originalName: name,
          source: "qcbf",
          units: "",
          levels: [],
          inferredType: "continuous",
          isIdentifier: true,
        })),
        rowCount: 6,
        qcbfRowCount: 6,
        qcbfHash: "q",
        externalHash: null,
      },
    });
    const rows = ["01", "01", "1", "1", "", ""].map((code, i) => ({
      participant_id: `p${i}`,
      code,
      visit: ["10", "1", "2", "2", "1", "10"][i],
      score: `${i + 1}`,
      site: `${i % 2}`,
      run: "ASL_1",
    }));
    vi.mocked(invoke).mockResolvedValueOnce(rows).mockResolvedValueOnce(rows);
    renderComponent();
    await waitFor(() => expect(screen.getByTestId("scatter-canvas")).toBeInTheDocument());
    const props = vi.mocked(ResponsiveScatterPlotCanvas).mock.lastCall![0];
    const points = props.data.flatMap((series) => series.data);
    expect(points).toHaveLength(6);
    expect(props.axisBottom?.tickValues).toEqual([0, 1, 2]);
    expect(screen.getByText(/multiple measurements at the same X/i)).toBeInTheDocument();
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
    };
    const layer = props.layers!.find((entry) => typeof entry === "function") as any;
    expect(props.layers!.indexOf(layer as never)).toBeLessThan(props.layers!.indexOf("nodes"));
    layer(ctx, { nodes: points.map((data) => ({ data, x: Number(data.x) * 10, y: data.y })) });
    expect(ctx.moveTo).toHaveBeenCalledExactlyOnceWith(0, 2);
    expect(ctx.lineTo).toHaveBeenCalledExactlyOnceWith(20, 1);
    const original = points.find((p) => "id" in p && p.id === "p0_ASL_1")!;
    const tooltip = render(await props.tooltip!({ node: { data: original } } as never));
    expect(tooltip.container).toHaveTextContent("X: 10");
    props.renderNode!(
      { ...ctx, arc: vi.fn(), fill: vi.fn() } as unknown as CanvasRenderingContext2D,
      { index: 0, x: 40, y: 50, size: 8, data: original } as never,
    );
    fireEvent.click(screen.getByTestId("scatter-canvas"), { clientX: 110, clientY: 70 });
    expect(useVisualizationStore.getState().selectedPointId).toBe("p0_ASL_1");
    expect(props.data.map((s) => s.id)).toEqual(["0", "1"]);
    project.uiState.dataVis!.columnTypes!.visit = "continuous";
    act(() => useProjectStore.setState({ project: { ...project } }));
    await waitFor(() => expect(useVisualizationStore.getState().chartData[0].x).toBe(10));
    const numeric = vi.mocked(ResponsiveScatterPlotCanvas).mock.lastCall![0];
    vi.clearAllMocks();
    (numeric.layers!.find((entry) => typeof entry === "function") as any)(ctx, {
      nodes: numeric.data
        .flatMap((s) => s.data)
        .map((data) => ({ data, x: Number(data.x) * 10, y: data.y })),
    });
    expect(ctx.moveTo).toHaveBeenCalledExactlyOnceWith(10, 2);
    expect(ctx.lineTo).toHaveBeenCalledExactlyOnceWith(100, 1);
  });

  it.each(["scatter", "swarm"] as const)(
    "lets the user choose between ambiguous %s points without slowing down isolated clicks",
    async (kind) => {
      const user = userEvent.setup();
      const scatter = kind === "scatter";
      Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
        axisAssignment: { x: "visit", y: "score", colorBy: null },
        columnTypes: { visit: scatter ? "continuous" : "nominal", score: "continuous" },
      });
      vi.mocked(invoke).mockResolvedValueOnce(
        ["sub-001", "sub-002", "sub-003"].map((subject, i) => ({
          participant_id: subject,
          subject,
          session: "01",
          run: `ASL_${i + 1}`,
          visit: "1",
          score: i === 2 ? "100" : "10",
        })),
      );
      renderComponent();
      const canvas = await screen.findByTestId(`${kind}-canvas`);
      vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(20, 15, 300, 440));
      const ctx = { beginPath: vi.fn(), arc: vi.fn(), fill: vi.fn(), stroke: vi.fn() };
      function draw() {
        useVisualizationStore.getState().chartData.forEach((data, i) => {
          const node = {
            index: i,
            data,
            color: "orange",
            size: 8,
            x: i === 2 ? 140 : scatter ? 80 : 80 + i * 8,
            y: 60,
          };
          if (scatter) {
            vi.mocked(ResponsiveScatterPlotCanvas).mock.lastCall![0].renderNode!(
              ctx as unknown as CanvasRenderingContext2D,
              node as never,
            );
          } else {
            vi.mocked(ResponsiveSwarmPlotCanvas).mock.lastCall![0].renderCircle!(
              ctx as unknown as CanvasRenderingContext2D,
              { node } as never,
            );
          }
        });
      }

      draw();
      fireEvent.click(canvas, { clientX: 230, clientY: 95 });
      expect(useVisualizationStore.getState().selectedPointId).toBe("sub-003_ASL_3");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

      draw();
      fireEvent.click(canvas, { clientX: 190, clientY: 125 });
      expect(useVisualizationStore.getState().selectedPointId).toBe("sub-003_ASL_3");
      fireEvent.click(canvas, { clientX: scatter ? 170 : 173, clientY: 95 });
      const picker = await screen.findByRole("dialog", { name: "Choose a point" });
      const buttons = within(picker).getAllByRole("button");
      const [first, second] = buttons;
      expect(buttons).toHaveLength(2);
      expect(first).toHaveTextContent("sub-001 · Session 01 · Run ASL_1");
      expect(second).toHaveTextContent("sub-002 · Session 01 · Run ASL_2");
      expect(useVisualizationStore.getState().selectedPointId).toBe("sub-003_ASL_3");
      await waitFor(() => expect(first).toHaveFocus());
      await user.tab();
      expect(second).toHaveFocus();
      await user.keyboard("{Enter}");
      expect(useVisualizationStore.getState().selectedPointId).toBe("sub-002_ASL_2");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    },
  );

  it("shows prompt when no axes selected", () => {
    renderComponent();
    expect(screen.getByTestId("chart-panel")).toHaveTextContent("Select X and Y columns to begin.");
  });

  it("shows prompt when only X selected", () => {
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      axisAssignment: { x: "age", y: null, colorBy: null },
    });
    renderComponent();
    expect(screen.getByTestId("chart-panel")).toHaveTextContent(
      "Assign both X and Y to render the chart.",
    );
  });

  it("shows unsupported message when Y is not continuous", () => {
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      axisAssignment: { x: "age", y: "group", colorBy: null },
      columnTypes: { age: "continuous", group: "nominal" },
    });
    useVisualizationStore.setState({
      inspection: {
        columns: [
          {
            name: "age",
            originalName: "age",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
          {
            name: "group",
            originalName: "group",
            source: "qcbf",
            units: "",
            inferredType: "nominal",
            levels: [],
            isIdentifier: false,
          },
        ],
        rowCount: 5,
        qcbfRowCount: 5,
        qcbfHash: "abc",
        externalHash: null,
      },
    });
    renderComponent();
    expect(screen.getByTestId("chart-panel")).toHaveTextContent("Unsupported combination");
  });

  it("reports missing axis values even with active range filters", async () => {
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      axisAssignment: { x: "age", y: "score", colorBy: null },
      columnTypes: { age: "continuous", score: "continuous" },
      qcbfSource: { relativePath: "test.tsv", fileHash: "abc" },
      joinConfig: null,
      domainFilters: { xMin: 15, xMax: null, yMin: null, yMax: null },
    });
    useVisualizationStore.setState({
      inspection: {
        columns: [
          {
            name: "age",
            originalName: "age",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
          {
            name: "score",
            originalName: "score",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
        ],
        rowCount: 5,
        qcbfRowCount: 5,
        qcbfHash: "abc",
        externalHash: null,
      },
      chartData: [],
    });
    vi.mocked(invoke).mockResolvedValueOnce([{ age: "20", score: "n/a" }]);
    renderComponent();
    await waitFor(() => expect(useVisualizationStore.getState().exclusionCount.excluded).toBe(1));
    expect(screen.getByTestId("chart-panel")).toHaveTextContent(
      "No plottable data. Selected columns have no valid values.",
    );
  });

  it("renders scatter canvas for continuous×continuous", async () => {
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      axisAssignment: { x: "age", y: "score", colorBy: null },
      columnTypes: { age: "continuous", score: "continuous" },
      qcbfSource: { relativePath: "test.tsv", fileHash: "abc" },
      joinConfig: null,
    });
    useVisualizationStore.setState({
      inspection: {
        columns: [
          {
            name: "age",
            originalName: "age",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
          {
            name: "score",
            originalName: "score",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
        ],
        rowCount: 5,
        qcbfRowCount: 5,
        qcbfHash: "abc",
        externalHash: null,
      },
      chartData: [
        { x: 25, y: 100, id: "1", participantId: "p1", subject: "s1", session: "01", run: "01" },
        { x: 30, y: 110, id: "2", participantId: "p2", subject: "s2", session: "01", run: "01" },
      ],
    });
    const column = useVisualizationStore.getState().inspection!.columns[0];
    useVisualizationStore
      .getState()
      .inspection!.columns.push(
        { ...column, name: "MeanMotion_x", originalName: "MeanMotion", units: "mm" },
        { ...column, name: "MeanMotion_y", originalName: "MeanMotion", source: "external" },
      );
    useVisualizationStore.getState().pinScan(useVisualizationStore.getState().chartData[0]);
    vi.mocked(invoke).mockResolvedValueOnce([
      {
        participant_id: "p1",
        run: "01",
        age: "25",
        score: "100",
        MeanMotion_x: "0.2",
        MeanMotion_y: "9",
      },
    ]);
    renderComponent();
    expect(screen.getByTestId("scatter-canvas")).toBeInTheDocument();
    await waitFor(() => expect(useVisualizationStore.getState().chartData[0].meanMotion).toBe(0.2));
    expect(invoke).toHaveBeenCalledWith(
      "read_data_columns",
      expect.objectContaining({ columnNames: ["age", "score", "MeanMotion_x"] }),
    );
    const ctx = {
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      strokeRect: vi.fn(),
      fillStyle: "",
    };
    const props = vi.mocked(ResponsiveScatterPlotCanvas).mock.calls[0][0];
    expect(props.axisRight).toBeNull();
    props.renderNode!(
      ctx as unknown as CanvasRenderingContext2D,
      { x: 1, y: 2, size: 10, color: "orange", data: { id: "1" } } as never,
    );
    expect(ctx.strokeRect).toHaveBeenCalledOnce();
    expect(ctx.fillStyle).toBe("orange");
  });

  it.each(["continuous", "nominal"] as const)(
    "toggles the right Y-axis and its margin without refetching with %s X",
    async (xType) => {
      Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
        axisAssignment: { x: "age", y: "score", colorBy: null },
        columnTypes: { age: xType, score: "continuous" },
      });
      const settings = useProjectStore.getState().project!.uiState.dataVis;
      vi.mocked(invoke).mockResolvedValueOnce([{ participant_id: "p1", age: "25", score: "100" }]);
      renderComponent();
      await waitFor(() => expect(useVisualizationStore.getState().chartData).toHaveLength(1));
      const chart =
        xType === "continuous" ? ResponsiveScatterPlotCanvas : ResponsiveSwarmPlotCanvas;
      const leftAxis = vi.mocked(chart).mock.lastCall![0].axisLeft;

      let revision = 0;
      for (const preferences of [{}, { showRightAxis: true }, { showRightAxis: false }]) {
        act(() =>
          useProjectStore.getState().acceptSnapshot({
            ...projectFixture("same-id", "Test", "/test/project", {
              uiState: { dataVis: { ...settings, ...preferences } },
            }),
            acceptedRevision: ++revision,
          }),
        );
        const props = vi.mocked(chart).mock.lastCall![0];
        expect(props.axisRight).toEqual(preferences.showRightAxis ? {} : null);
        expect(props.margin?.right).toBe(preferences.showRightAxis ? 70 : 20);
        expect(props.axisLeft).toEqual(leftAxis);
      }
      expect(invoke).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["continuous", "nominal"] as const)(
    "defaults indicators on and toggles them independently with %s X",
    async (xType) => {
      Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
        axisAssignment: { x: "age", y: "score", colorBy: null },
        columnTypes: { age: xType, score: "continuous" },
      });
      const settings = useProjectStore.getState().project!.uiState.dataVis;
      const colorScheme = xType === "continuous" ? "light" : "dark";
      vi.mocked(invoke).mockResolvedValueOnce([
        { participant_id: "p1", age: "25", score: "100" },
        { participant_id: "p2", age: "30", score: "110" },
      ]);
      renderComponent(colorScheme);
      await waitFor(() => expect(useVisualizationStore.getState().chartData).toHaveLength(2));
      const [point, other] = useVisualizationStore.getState().chartData;
      act(() => {
        useVisualizationStore.getState().pinScan(point);
        useVisualizationStore.getState().selectPoint(point.id);
      });

      function draw(id: string) {
        const ctx = {
          beginPath: vi.fn(),
          arc: vi.fn(),
          fill: vi.fn(),
          stroke: vi.fn(),
          strokeRect: vi.fn(),
          fillStyle: "",
          strokeStyle: "",
          lineWidth: 0,
        };
        const node = { x: 10, y: 20, size: 10, color: "orange", data: { id } };
        if (xType === "continuous") {
          vi.mocked(ResponsiveScatterPlotCanvas).mock.lastCall![0].renderNode!(
            ctx as unknown as CanvasRenderingContext2D,
            node as never,
          );
        } else {
          vi.mocked(ResponsiveSwarmPlotCanvas).mock.lastCall![0].renderCircle!(
            ctx as unknown as CanvasRenderingContext2D,
            { node } as never,
          );
        }
        return ctx;
      }

      let revision = 0;
      for (const preferences of [
        {},
        { showSelectedPointIndicator: false },
        { showSelectedPointIndicator: true, showPinnedPointIndicator: false },
        { showSelectedPointIndicator: false, showPinnedPointIndicator: false },
        { showSelectedPointIndicator: true, showPinnedPointIndicator: true },
      ]) {
        act(() =>
          useProjectStore.getState().acceptSnapshot({
            ...projectFixture("same-id", "Test", "/test/project", {
              uiState: { dataVis: { ...settings, ...preferences } },
            }),
            acceptedRevision: ++revision,
          }),
        );
        const selected = preferences.showSelectedPointIndicator ?? true;
        const pinned = preferences.showPinnedPointIndicator ?? true;
        const ctx = draw(point.id);
        expect(ctx.stroke).toHaveBeenCalledTimes(Number(selected));
        expect(ctx.arc.mock.lastCall).toEqual([10, 20, selected ? 8 : 5, 0, Math.PI * 2]);
        expect(ctx.strokeRect).toHaveBeenCalledTimes(Number(pinned));
        if (pinned) expect(ctx.strokeRect).toHaveBeenCalledWith(-1, 9, 22, 22);
        expect(ctx.fillStyle).toBe("orange");
        expect(ctx.strokeStyle).toBe(colorScheme === "dark" ? "white" : "black");
        expect(draw(other.id).stroke).not.toHaveBeenCalled();
        expect(draw(other.id).strokeRect).not.toHaveBeenCalled();
        expect(screen.queryByTestId("chart-indicator-key") !== null).toBe(selected || pinned);
        expect(useVisualizationStore.getState().selectedPointId).toBe(point.id);
        expect(useVisualizationStore.getState().pinnedScan?.id).toBe(point.id);
      }
      act(() => useVisualizationStore.getState().selectPoint(other.id));
      expect(draw(point.id).stroke).not.toHaveBeenCalled();
      expect(draw(point.id).strokeRect).toHaveBeenCalledOnce();
      expect(draw(other.id).stroke).toHaveBeenCalledOnce();
      expect(draw(other.id).strokeRect).not.toHaveBeenCalled();
      expect(invoke).toHaveBeenCalledTimes(1);
    },
  );

  it("orders swarm categories and colors by inspection, then saved levels without refetching", async () => {
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      axisAssignment: { x: "group", y: "score", colorBy: "site" },
      columnTypes: { group: "nominal", score: "continuous", site: "ordinal" },
      qcbfSource: { relativePath: "test.tsv", fileHash: "abc" },
      joinConfig: null,
      chartOpacity: 1,
    });
    useVisualizationStore.setState({
      inspection: {
        columns: [
          {
            name: "group",
            originalName: "group",
            source: "qcbf",
            units: "",
            inferredType: "nominal",
            levels: ["B", "A", "Absent"],
            isIdentifier: false,
          },
          {
            name: "score",
            originalName: "score",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
          {
            name: "site",
            originalName: "site",
            source: "external",
            units: "",
            inferredType: "ordinal",
            levels: ["blue", "red"],
            isIdentifier: false,
          },
        ],
        rowCount: 5,
        qcbfRowCount: 5,
        qcbfHash: "abc",
        externalHash: null,
      },
    });
    vi.mocked(invoke).mockResolvedValueOnce([
      { participant_id: "p1", group: "A", score: "100", site: "red" },
      { participant_id: "p2", group: "B", score: "110", site: "blue" },
      { participant_id: "p3", group: "C", score: "120", site: "" },
    ]);
    renderComponent();
    const canvas = await screen.findByTestId("swarm-canvas");
    expect(vi.mocked(ResponsiveSwarmPlotCanvas).mock.lastCall![0].axisRight).toBeNull();
    expect(JSON.parse(canvas.getAttribute("data-groups")!)).toEqual(["B", "A", "C"]);
    expect(JSON.parse(canvas.getAttribute("data-colors")!)).toEqual([
      "rgba(86, 180, 233, 1)",
      "rgba(230, 159, 0, 1)",
      "rgba(0, 158, 115, 1)",
    ]);

    act(() => {
      useProjectStore.getState().acceptSnapshot({
        ...projectFixture("same-id", "Test", "/test/project", {
          uiState: {
            dataVis: {
              ...useProjectStore.getState().project!.uiState.dataVis,
              levelOrderings: { group: ["C", "A", "B"], site: ["red", "blue"] },
              domainFilters: { xMin: null, xMax: null, yMin: 110, yMax: null },
            },
          },
        }),
        acceptedRevision: 1,
      });
    });
    expect(JSON.parse(canvas.getAttribute("data-groups")!)).toEqual(["C", "B"]);
    expect(JSON.parse(canvas.getAttribute("data-colors")!)).toEqual([
      "rgba(86, 180, 233, 1)",
      "rgba(0, 158, 115, 1)",
    ]);
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("uses saved color order in scatterplots without renumbering filtered categories", async () => {
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      axisAssignment: { x: "age", y: "score", colorBy: "site" },
      columnTypes: { age: "continuous", score: "continuous", site: "nominal" },
      levelOrderings: { site: ["red", "blue"] },
      domainFilters: { xMin: null, xMax: null, yMin: 110, yMax: null },
      chartOpacity: 1,
    });
    vi.mocked(invoke).mockResolvedValueOnce([
      { participant_id: "p1", age: "25", score: "110", site: "blue" },
      { participant_id: "p2", age: "30", score: "100", site: "red" },
      { participant_id: "p3", age: "35", score: "120", site: "" },
    ]);
    renderComponent();
    const canvas = await screen.findByTestId("scatter-canvas");
    expect(JSON.parse(canvas.getAttribute("data-series")!)).toEqual(["blue", "Unknown"]);
    expect(JSON.parse(canvas.getAttribute("data-colors")!)).toEqual([
      "rgba(86, 180, 233, 1)",
      "rgba(0, 158, 115, 1)",
    ]);
  });

  it("computes linear scale bounds with 5% padding by default", () => {
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      axisAssignment: { x: "age", y: "score", colorBy: null },
      columnTypes: { age: "continuous", score: "continuous" },
      qcbfSource: { relativePath: "test.tsv", fileHash: "abc" },
      joinConfig: null,
    });
    useVisualizationStore.setState({
      inspection: {
        columns: [
          {
            name: "age",
            originalName: "age",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
          {
            name: "score",
            originalName: "score",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
        ],
        rowCount: 5,
        qcbfRowCount: 5,
        qcbfHash: "abc",
        externalHash: null,
      },
      chartData: [
        { x: 20, y: 100, id: "1", participantId: "p1", subject: "s1", session: "01", run: "01" },
        { x: 40, y: 200, id: "2", participantId: "p2", subject: "s2", session: "01", run: "01" },
      ],
    });
    renderComponent();

    const canvas = screen.getByTestId("scatter-canvas");
    const xScale = JSON.parse(canvas.getAttribute("data-xscale") || "{}");
    const yScale = JSON.parse(canvas.getAttribute("data-yscale") || "{}");

    // X: min=20, max=40, range=20, pad=1 => min=19, max=41
    expect(xScale.min).toBe(19);
    expect(xScale.max).toBe(41);

    // Y: min=100, max=200, range=100, pad=5 => min=95, max=205
    expect(yScale.min).toBe(95);
    expect(yScale.max).toBe(205);
  });

  it("respects domain filters exactly when provided", () => {
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      axisAssignment: { x: "age", y: "score", colorBy: null },
      columnTypes: { age: "continuous", score: "continuous" },
      qcbfSource: { relativePath: "test.tsv", fileHash: "abc" },
      joinConfig: null,
      domainFilters: { xMin: 15, xMax: 45, yMin: 90, yMax: 210 },
    });
    useVisualizationStore.setState({
      inspection: {
        columns: [
          {
            name: "age",
            originalName: "age",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
          {
            name: "score",
            originalName: "score",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
        ],
        rowCount: 5,
        qcbfRowCount: 5,
        qcbfHash: "abc",
        externalHash: null,
      },
      chartData: [
        { x: 20, y: 100, id: "1", participantId: "p1", subject: "s1", session: "01", run: "01" },
        { x: 40, y: 200, id: "2", participantId: "p2", subject: "s2", session: "01", run: "01" },
      ],
    });
    renderComponent();

    const canvas = screen.getByTestId("scatter-canvas");
    const xScale = JSON.parse(canvas.getAttribute("data-xscale") || "{}");
    const yScale = JSON.parse(canvas.getAttribute("data-yscale") || "{}");

    expect(xScale.min).toBe(15);
    expect(xScale.max).toBe(45);
    expect(yScale.min).toBe(90);
    expect(yScale.max).toBe(210);
  });

  it("does not reset selected point when unrelated visualization store state changes", () => {
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      axisAssignment: { x: "age", y: "score", colorBy: null },
      columnTypes: { age: "continuous", score: "continuous" },
      qcbfSource: { relativePath: "test.tsv", fileHash: "abc" },
      joinConfig: null,
    });
    useVisualizationStore.setState({
      inspection: {
        columns: [
          {
            name: "age",
            originalName: "age",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
          {
            name: "score",
            originalName: "score",
            source: "qcbf",
            units: "",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
        ],
        rowCount: 5,
        qcbfRowCount: 5,
        qcbfHash: "abc",
        externalHash: null,
      },
      chartData: [
        { x: 25, y: 100, id: "1", participantId: "p1", subject: "s1", session: "01", run: "01" },
      ],
      selectedPointId: "1",
    });

    const selectPointSpy = vi.spyOn(useVisualizationStore.getState(), "selectPoint");

    renderComponent();

    selectPointSpy.mockClear();

    // Simulate opening settings drawer
    useProjectStore.getState().acceptSnapshot({
      ...projectFixture("same-id", "Test", "/test/project", {
        uiState: {
          dataVis: {
            ...useProjectStore.getState().project!.uiState.dataVis,
            filtersExpanded: true,
          },
        },
      }),
      acceptedRevision: 1,
    });

    expect(selectPointSpy).not.toHaveBeenCalledWith(null);
  });
});
