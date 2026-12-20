import { invoke } from "@tauri-apps/api/core";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TestMantineProvider as MantineProvider } from "../../test/render";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useVisualizationStore } from "../../stores/visualizationStore";
import SettingsDrawer from "./SettingsDrawer";
import { useProjectStore } from "../../stores/projectStore";
import { projectView } from "../../schemas/project";
import { projectFixture } from "../../test/projectFixtures";
import { activateProjectLease, resetProjectLifecycleForTests } from "../../lib/projectLifecycle";

afterEach(() => {
  cleanup();
  useProjectStore.getState().cancelAutosave();
  resetProjectLifecycleForTests();
  vi.mocked(invoke).mockReset();
});

function renderComponent() {
  return render(
    <MantineProvider env="test">
      <SettingsDrawer />
    </MantineProvider>,
  );
}

describe("SettingsDrawer", () => {
  beforeEach(() => {
    useVisualizationStore.setState({ chartData: [] });
    useProjectStore.setState({
      project: projectView(
        projectFixture("project-1", "Project", "/project", { uiState: { dataVis: {} } }),
      ),
    });
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      domainFilters: { xMin: null, xMax: null, yMin: null, yMax: null },
      filtersExpanded: false,
      pointSize: 6,
      swarmSpacing: 2,
      chartOpacity: 0.8,
      showGridX: true,
      showGridY: true,
      nvRadiological: false,
      nvColorbar: true,
      nvCrosshair: true,
      nvCornerOrientation: false,
      nvColormap: "gray",
      nvSliceType: "multiplanar",
      nvBackColor: "black",
      xTickSize: 5,
      xTickPadding: 5,
      xTickRotation: -20,
      xLegendOverride: null,
      xLegendOffset: 36,
      yTickSize: 5,
      yTickPadding: 5,
      yTickRotation: 0,
      yLegendOverride: null,
      yLegendOffset: -40,
    });
  });

  it("does not render contents in DOM when closed", () => {
    renderComponent();
    expect(screen.queryByText("Nivo Chart Settings")).not.toBeInTheDocument();
  });

  it("renders settings drawer when filtersExpanded is true", () => {
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, { filtersExpanded: true });
    renderComponent();

    // Verify drawer container and sections exist
    expect(screen.getByTestId("settings-drawer")).toBeInTheDocument();
    expect(screen.getByText("Nivo Chart Settings")).toBeInTheDocument();
    expect(screen.getByText("Axes Range Filters")).toBeInTheDocument();
    expect(screen.getByText("NiiVue Image Viewer Settings")).toBeInTheDocument();
    expect(screen.getByTestId("setting-point-size")).toBeInTheDocument();
    expect(screen.getByTestId("setting-swarm-spacing")).toBeInTheDocument();
    expect(screen.getByTestId("setting-chart-opacity")).toBeInTheDocument();
    expect(screen.getByTestId("setting-show-grid-x")).toBeInTheDocument();
    expect(screen.getByTestId("setting-show-grid-y")).toBeInTheDocument();
    expect(screen.getByTestId("setting-show-selected-point-indicator")).toBeChecked();
    expect(screen.getByTestId("setting-show-pinned-point-indicator")).toBeChecked();
    expect(screen.getByTestId("filter-x-min")).toBeInTheDocument();
    expect(screen.getByTestId("filter-x-max")).toBeInTheDocument();
    expect(screen.getByTestId("filter-y-min")).toBeInTheDocument();
    expect(screen.getByTestId("filter-y-max")).toBeInTheDocument();
    expect(screen.getByTestId("setting-x-legend-override")).toBeInTheDocument();
    expect(screen.getByTestId("setting-x-legend-offset")).toBeInTheDocument();
    expect(screen.getByTestId("setting-x-tick-size")).toBeInTheDocument();
    expect(screen.getByTestId("setting-x-tick-padding")).toBeInTheDocument();
    expect(screen.getByTestId("setting-x-tick-rotation")).toBeInTheDocument();

    expect(screen.getByTestId("setting-y-legend-override")).toBeInTheDocument();
    expect(screen.getByTestId("setting-y-legend-offset")).toBeInTheDocument();
    expect(screen.getByTestId("setting-y-tick-size")).toBeInTheDocument();
    expect(screen.getByTestId("setting-y-tick-padding")).toBeInTheDocument();
    expect(screen.getByTestId("setting-y-tick-rotation")).toBeInTheDocument();
    expect(screen.getByTestId("setting-show-right-axis")).not.toBeChecked();
    expect(screen.getByTestId("setting-nv-slice-type")).toBeInTheDocument();
    expect(screen.getByTestId("setting-nv-colormap")).toBeInTheDocument();
    expect(screen.getByTestId("setting-nv-back-color")).toBeInTheDocument();
    expect(screen.getByTestId("setting-nv-colorbar")).toBeInTheDocument();
    expect(screen.getByTestId("setting-nv-crosshair")).toBeInTheDocument();
    expect(screen.getByTestId("setting-nv-radiological")).toBeInTheDocument();
    expect(screen.getByTestId("setting-nv-corner-orientation")).toBeInTheDocument();
  });

  it("keeps decimal range input intact through project updates and only clears an empty bound", async () => {
    activateProjectLease("project-1", "/project");
    useProjectStore.getState().project!.uiState.dataVis!.filtersExpanded = true;
    const submitted: (number | null)[] = [];
    let accept!: () => void;
    vi.mocked(invoke).mockImplementation(async (_, args: any) => {
      const dataVis = args.edit.config;
      submitted.push(dataVis.domainFilters.xMin);
      if (submitted.length <= 2)
        await new Promise<void>((resolve) => {
          accept = resolve;
        });
      return {
        ...projectFixture("project-1", "Project", "/project", { uiState: { dataVis } }),
        acceptedRevision: submitted.length,
      };
    });
    const user = userEvent.setup();
    renderComponent();
    const input = screen.getByTestId("filter-x-min");
    await user.type(input, "0.");
    await act(async () => accept());
    expect(input).toHaveValue("0.");
    await user.keyboard("2");
    await act(async () => accept());
    await user.keyboard("5");
    await user.tab();
    await act(async () => useProjectStore.getState().flushEdits());
    expect(input).toHaveValue("0.25");
    expect(submitted).toEqual([0, 0.2, 0.25]);

    await user.click(input);
    await user.keyboard("{Control>}a{/Control}-");
    expect(input).toHaveValue("-");
    await user.tab();
    expect(screen.getByTestId("filter-x-max")).toHaveFocus();
    expect(input).toHaveValue("0.25");
    expect(submitted).not.toContain(null);

    await user.clear(input);
    await user.tab();
    await act(async () => useProjectStore.getState().flushEdits());
    expect(input).toHaveValue("");
    expect(submitted[submitted.length - 1]).toBeNull();
  });

  it("toggles the right Y-axis through accepted project preferences", async () => {
    resetProjectLifecycleForTests();
    activateProjectLease("project-1", "/project");
    vi.mocked(invoke).mockClear();
    const settings = useProjectStore.getState().project!.uiState.dataVis;
    Object.assign(settings!, { filtersExpanded: true });
    const user = userEvent.setup();
    renderComponent();
    await user.click(screen.getByTestId("settings-tab-axes"));
    const toggle = screen.getByTestId("setting-show-right-axis");
    expect(toggle).not.toBeChecked();

    let revision = 0;
    for (const showRightAxis of [true, false]) {
      vi.mocked(invoke).mockResolvedValueOnce({
        ...projectFixture("project-1", "Project", "/project", {
          uiState: { dataVis: { ...settings, showRightAxis } },
        }),
        acceptedRevision: ++revision,
      });
      await user.click(toggle);
      await act(async () => useProjectStore.getState().flushEdits());
      expect(toggle).toHaveProperty("checked", showRightAxis);
      expect(invoke).toHaveBeenLastCalledWith(
        "accept_project_edit",
        expect.objectContaining({
          edit: { kind: "visualization", config: expect.objectContaining({ showRightAxis }) },
        }),
      );
    }
  });
});
