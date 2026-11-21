import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TestMantineProvider as MantineProvider } from "../../test/render";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import ChartPanel from "./ChartPanel";
import { activateProjectLease, resetProjectLifecycleForTests } from "../../lib/projectLifecycle";

vi.mock("@nivo/scatterplot", () => ({
  ResponsiveScatterPlotCanvas: () => <div data-testid="connected-scatter" />,
}));
vi.mock("@nivo/swarmplot", () => ({
  ResponsiveSwarmPlotCanvas: () => <div data-testid="automatic-swarm" />,
}));

import { useVisualizationStore } from "../../stores/visualizationStore";
import AxisAssignment from "./AxisAssignment";
import { useProjectStore } from "../../stores/projectStore";
import { projectView } from "../../schemas/project";
import { projectFixture } from "../../test/projectFixtures";

afterEach(cleanup);

function renderComponent() {
  return render(
    <MantineProvider env="test">
      <AxisAssignment />
    </MantineProvider>,
  );
}

describe("AxisAssignment", () => {
  beforeEach(() => {
    useProjectStore.setState({
      project: projectView(
        projectFixture("project-1", "Project", "/project", { uiState: { dataVis: {} } }),
      ),
    });
    useVisualizationStore.setState({
      inspection: null,
    });
  });

  it("renders nothing when inspection is null", () => {
    const { container } = renderComponent();
    expect(container.querySelector("[data-testid='axis-assignment']")).toBeNull();
  });

  it.each([
    ["qcbf", "nominal group", "nominal site"],
    ["external", "nominal group ExploreASL stats", "nominal site External table"],
  ] as const)("labels mixed Color by sources (site: %s)", (source, group, site) => {
    useVisualizationStore.setState({
      inspection: {
        columns: [
          {
            name: "group",
            originalName: "group",
            source: "qcbf",
            units: "",
            inferredType: "nominal",
            levels: ["A", "B"],
            isIdentifier: false,
          },
          {
            name: "site",
            originalName: "site",
            source,
            units: "",
            inferredType: "nominal",
            levels: ["A", "B"],
            isIdentifier: false,
          },
        ],
        rowCount: 2,
        qcbfRowCount: 2,
        qcbfHash: "abc",
        externalHash: source === "external" ? "def" : null,
      },
    });

    renderComponent();
    fireEvent.click(screen.getByTestId("color-by-select"));
    expect(screen.getByRole("option", { name: "None" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: group })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: site })).toBeInTheDocument();
  });

  it("renders inspected selects and explicitly opts into Subject connections through accepted preferences", async () => {
    useVisualizationStore.setState({
      inspection: {
        columns: [
          {
            name: "age",
            originalName: "LongitudinalTimePoint",
            source: "qcbf",
            units: "years",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
          {
            name: "group",
            originalName: "subject",
            source: "qcbf",
            units: "",
            inferredType: "nominal",
            levels: ["A", "B"],
            isIdentifier: true,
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
        rowCount: 10,
        qcbfRowCount: 10,
        qcbfHash: "abc",
        externalHash: null,
      },
    });

    const view = renderComponent();
    expect(screen.getByTestId("axis-assignment")).toBeInTheDocument();
    expect(screen.getByTestId("x-axis-select")).toBeInTheDocument();
    expect(screen.getByTestId("y-axis-select")).toBeInTheDocument();
    expect(screen.getByTestId("color-by-select")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("y-axis-select"));
    expect(screen.queryByRole("option", { name: /group/ })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: /age/ })).toBeInTheDocument();
    view.unmount();
    resetProjectLifecycleForTests();
    activateProjectLease("project-1", "/project");
    vi.mocked(invoke).mockReset();
    const config = {
      axisAssignment: { x: "age", y: "score", colorBy: "group" },
      columnTypes: { age: "ordinal", score: "continuous", group: "nominal" },
    };
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, config);
    let revision = 0;
    vi.mocked(invoke).mockImplementation(async (command, args: any) =>
      command === "read_data_columns"
        ? ["1", "3"].map((age) => ({ participant_id: `p${age}`, group: "A", age, score: "2" }))
        : {
            ...projectFixture("project-1", "Project", "/project", {
              uiState: { dataVis: args.edit.config },
            }),
            acceptedRevision: ++revision,
          },
    );
    render(
      <MantineProvider env="test">
        <AxisAssignment />
        <ChartPanel />
      </MantineProvider>,
    );
    const control = screen.getByTestId("connect-by-select");
    expect(control).toHaveValue("None");
    fireEvent.click(control);
    expect(screen.getByRole("option", { name: /score/ })).toBeInTheDocument();
    fireEvent.keyDown(control, { key: "Escape" });
    await screen.findByRole("button", { name: "Connect by Subject" });
    expect(screen.getByTestId("automatic-swarm")).toBeInTheDocument();
    act(() => {
      useVisualizationStore.getState().selectPoint("p1_");
      useVisualizationStore.getState().pinScan(useVisualizationStore.getState().chartData[0]);
    });
    fireEvent.click(screen.getByRole("button", { name: "Connect by Subject" }));
    await act(async () => useProjectStore.getState().flushEdits());
    await screen.findByText(/Each line follows one subject across time points/);
    expect(control).toHaveValue("group");
    expect(useProjectStore.getState().project!.uiState.dataVis).toMatchObject(config);
    expect(useVisualizationStore.getState().selectedPointId).toBe("p1_");
    expect(useVisualizationStore.getState().pinnedScan?.id).toBe("p1_");
    act(() => useVisualizationStore.getState().setColumnType("age", "nominal"));
    await act(async () => useProjectStore.getState().flushEdits());
    expect(await screen.findByText(/ordinal or continuous X/)).toBeInTheDocument();
    fireEvent.click(control);
    fireEvent.click(screen.getByRole("option", { name: /None/ }));
    await act(async () => useProjectStore.getState().flushEdits());
    await waitFor(() => expect(control).toHaveValue("None"));
    expect(screen.getByTestId("automatic-swarm")).toBeInTheDocument();
    useProjectStore.getState().cancelAutosave();
    resetProjectLifecycleForTests();
  });

  it("filters excluded columns from all selects", () => {
    useVisualizationStore.setState({
      inspection: {
        columns: [
          {
            name: "age",
            originalName: "age",
            source: "qcbf",
            units: "years",
            inferredType: "continuous",
            levels: [],
            isIdentifier: false,
          },
          {
            name: "id",
            originalName: "id",
            source: "qcbf",
            units: "",
            inferredType: "nominal",
            levels: [],
            isIdentifier: true,
          },
          {
            name: "group",
            originalName: "group",
            source: "qcbf",
            units: "",
            inferredType: "nominal",
            levels: ["A", "B"],
            isIdentifier: false,
          },
        ],
        rowCount: 10,
        qcbfRowCount: 10,
        qcbfHash: "abc",
        externalHash: null,
      },
    });
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      columnTypes: { id: "excluded" },
    });

    renderComponent();
    fireEvent.click(screen.getByTestId("x-axis-select"));
    expect(screen.queryByRole("option", { name: /id/ })).not.toBeInTheDocument();
  });
});
