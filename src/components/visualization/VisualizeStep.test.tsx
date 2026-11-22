import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Niivue, NVImage } from "@niivue/niivue";
import { invoke } from "@tauri-apps/api/core";
import { TestMantineProvider as MantineProvider } from "../../test/render";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useVisualizationStore } from "../../stores/visualizationStore";
import VisualizeStep from "./VisualizeStep";
import { useProjectStore } from "../../stores/projectStore";
import { resetProjectStores } from "../../stores/projectStoreHydration";
import { projectFixture } from "../../test/projectFixtures";
import { projectView } from "../../schemas/project";

vi.mock("@nivo/scatterplot", () => ({
  ResponsiveScatterPlotCanvas: () => <div data-testid="scatter-canvas" />,
}));
vi.mock("@nivo/swarmplot", () => ({
  ResponsiveSwarmPlotCanvas: () => <div data-testid="swarm-canvas" />,
}));
vi.mock("@niivue/niivue", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@niivue/niivue")>();
  class MockNiivue extends actual.Niivue {
    attachToCanvas = vi.fn();
    setRadiologicalConvention = vi.fn();
    setSliceType = vi.fn();
    setMultiplanarLayout = vi.fn();
    setColormap = vi.fn(() => {
      // Real NiiVue recalculates automatic limits whenever the colormap changes.
      this.volumes[0].cal_min = 10;
      this.volumes[0].cal_max = 80;
    });
    addVolume(image: NVImage) {
      this.volumes = [image];
    }
    frac2mm = vi.fn(() => [12, 24, 36, 1] as [number, number, number, number]);
    mm2frac = vi.fn(() => [0.2, 0.3, 0.4] as [number, number, number]);
    updateGLVolume = vi.fn();
    removeVolumeByIndex = vi.fn((index: number) => {
      this.volumes.splice(index, 1);
    });
    drawScene = vi.fn();
    cleanup = vi.fn();
  }
  return { ...actual, Niivue: MockNiivue };
});

const originalGetContext = HTMLCanvasElement.prototype.getContext;
afterEach(cleanup);

function renderComponent() {
  return render(
    <MantineProvider env="test">
      <VisualizeStep />
    </MantineProvider>,
  );
}

describe("VisualizeStep", () => {
  beforeEach(() => {
    vi.spyOn(NVImage, "loadFromUrl").mockImplementation(
      async () => ({ id: "image", cal_min: 10, cal_max: 80 }) as NVImage,
    );
    useProjectStore.setState({
      project: projectView(
        projectFixture("test", "Test", "/test/project", {
          uiState: {
            dataVis: {
              axisAssignment: { x: "age", y: "Total_GM_B", colorBy: null },
              qcbfSource: { relativePath: "CoV_qCBF.tsv", fileHash: "cov" },
            },
          },
        }),
      ),
    });
    HTMLCanvasElement.prototype.getContext = vi.fn((type: string) => {
      if (type === "webgl2") return {} as WebGL2RenderingContext;
      return originalGetContext.call(document.createElement("canvas"), type);
    }) as typeof originalGetContext;
    useVisualizationStore.getState().reset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    HTMLCanvasElement.prototype.getContext = originalGetContext;
  });

  it("renders panels and keeps an independent pin across modes and primary clearing", async () => {
    await act(async () => {
      renderComponent();
    });
    expect(screen.getByTestId("dataviz-visualize-step")).toBeInTheDocument();
    expect(screen.getByTestId("dataviz-chart-panel")).toBeInTheDocument();
    expect(screen.getByTestId("dataviz-viewer-panel")).toBeInTheDocument();
    expect(screen.getByTestId("dataviz-panel-group")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Companion" })).toHaveValue("off");
    act(() =>
      useVisualizationStore.setState({
        chartData: [
          {
            id: "A",
            x: 1,
            y: 2,
            participantId: "sub-A_1",
            subject: "A",
            session: "1",
            run: "ASL_1",
          },
        ],
        selectedPointId: "A",
      }),
    );
    fireEvent.click(screen.getByTestId("pin-current"));
    act(() =>
      useVisualizationStore.setState({
        chartData: [
          {
            id: "B",
            x: 2,
            y: 3,
            participantId: "sub-B_2",
            subject: "B",
            session: "2",
            run: "ASL_2",
          },
        ],
        selectedPointId: "B",
      }),
    );
    await waitFor(() =>
      expect(NVImage.loadFromUrl).toHaveBeenCalledWith(
        expect.objectContaining({ url: "niivue://localhost/qCBF/sub-B_2/ASL_2.nii.gz" }),
      ),
    );
    const selectedHeader = screen.getByTestId("nifti-viewer-header");
    const companionHeader = screen.getByTestId("companion-viewer-header");
    expect(selectedHeader).toHaveTextContent("Selected · ASL · qCBF");
    expect(selectedHeader).toHaveTextContent("Subject: B");
    expect(companionHeader).toHaveTextContent("Pinned reference · ASL · qCBF");
    expect(companionHeader).toHaveTextContent("Subject: A");
    fireEvent.change(screen.getByTestId("companion-mode"), { target: { value: "structural" } });
    await waitFor(() =>
      expect(NVImage.loadFromUrl).toHaveBeenCalledWith(
        expect.objectContaining({ url: "niivue://localhost/rT1/sub-B_2" }),
      ),
    );
    expect(companionHeader).toHaveTextContent("Structural · rT1");
    expect(companionHeader).not.toHaveTextContent("Pinned reference");
    fireEvent.change(screen.getByTestId("companion-mode"), { target: { value: "pinned" } });
    act(() => useVisualizationStore.getState().selectPoint(null));
    expect(companionHeader).toHaveTextContent("Pinned reference · ASL · qCBF");
    expect(companionHeader).toHaveTextContent("Subject: A");
    expect(screen.getAllByRole("combobox", { name: "Companion" })).toHaveLength(1);
    fireEvent.click(screen.getByTestId("unpin"));
    expect(screen.queryByTestId("companion-canvas")).not.toBeInTheDocument();
    act(() =>
      useVisualizationStore.setState({
        selectedPointId: "B",
        inspection: {
          columns: [
            {
              name: "Total_GM_B",
              originalName: "Total_GM_B",
              source: "qcbf",
              units: "SD/mean",
              inferredType: "continuous",
              levels: [],
              isIdentifier: false,
            },
          ],
          rowCount: 1,
          qcbfRowCount: 1,
          qcbfHash: "cov",
          externalHash: null,
        },
      }),
    );
    expect(screen.getByTestId("scan-measurements")).toHaveTextContent("SD/mean");
    expect(screen.getByTestId("scan-measurements")).toHaveTextContent("CoV_qCBF.tsv");
    expect(screen.getByTestId("scan-measurements")).not.toHaveTextContent("mL/100g/min");
    expect(screen.getByTestId("scan-measurements")).toHaveTextContent("Mean motion: —");
  });

  it("finds a plotted scan by subject, session, and run without changing the pin or chart filters", async () => {
    const user = userEvent.setup();
    Object.assign(useProjectStore.getState().project!.uiState.dataVis!, {
      columnTypes: { age: "continuous", Total_GM_B: "continuous" },
      domainFilters: { xMin: null, xMax: null, yMin: 2, yMax: null },
    });
    const target = {
      participant_id: "sub-014_02",
      subject: "sub-014",
      session: "02",
      run: "ASL_2",
      age: "20",
      Total_GM_B: "3",
    };
    vi.mocked(invoke).mockResolvedValueOnce([
      { ...target, participant_id: "sub-014_01", session: "01", run: "ASL_1" },
      target,
      target,
      { ...target, run: "ASL_3", Total_GM_B: "1" },
    ]);
    renderComponent();
    const count = await screen.findByText("3 points plotted (1 filtered out by domain filters)");
    const search = screen.getByRole("combobox", { name: "Find a scan" });
    const pin = useVisualizationStore.getState().chartData[0];
    act(() => {
      useVisualizationStore.getState().selectPoint(pin.id);
      useVisualizationStore.getState().pinScan(pin);
    });
    expect(search).toHaveValue("sub-014 · Session 01 · Run ASL_1");
    await user.click(search);
    const results = within(screen.getByRole("listbox", { name: "Find a scan" }));
    expect(results.getAllByRole("option")).toHaveLength(2);
    await user.clear(search);
    await user.type(search, "014 02 asl_2");
    expect(results.getAllByRole("option")).toHaveLength(1);
    expect(results.getByRole("option", { name: "sub-014 · Session 02 · Run ASL_2" })).toBeVisible();
    expect(useVisualizationStore.getState().selectedPointId).toBe(pin.id);
    expect(count).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{Enter}");

    expect(search).toHaveValue("sub-014 · Session 02 · Run ASL_2");
    expect(useVisualizationStore.getState().selectedPointId).toBe("sub-014_02_ASL_2");
    expect(useVisualizationStore.getState().pinnedScan?.id).toBe(pin.id);
    expect(screen.getByRole("combobox", { name: "Companion" })).toHaveValue("pinned");
    await waitFor(() =>
      expect(NVImage.loadFromUrl).toHaveBeenCalledWith(
        expect.objectContaining({ url: "niivue://localhost/qCBF/sub-014_02/ASL_2.nii.gz" }),
      ),
    );
  });

  it("reuses the selected qCBF image when returning to Visualization until the project resets", async () => {
    const rows = [{ participant_id: "sub-01", run: "ASL_1", age: "20", Total_GM_B: "3" }];
    vi.mocked(invoke).mockResolvedValueOnce(rows).mockResolvedValueOnce(rows);
    const install = vi.spyOn(Niivue.prototype, "addVolume");
    const first = renderComponent();
    await waitFor(() => expect(useVisualizationStore.getState().chartData).toHaveLength(1));
    const store = useVisualizationStore.getState();
    act(() => store.selectPoint(store.chartData[0].id));
    await waitFor(() => expect(install).toHaveBeenCalledOnce());
    const image = install.mock.calls[0][0];
    image.cal_max = 50;
    first.unmount();

    const second = renderComponent();
    await waitFor(() => expect(install).toHaveBeenCalledTimes(2));
    expect(install.mock.calls[1][0]).toBe(image);
    expect(image.cal_max).toBe(80);
    expect(NVImage.loadFromUrl).toHaveBeenCalledOnce();

    second.unmount();
    resetProjectStores();
    expect(useVisualizationStore.getState()).toMatchObject({
      selectedPointId: null,
      selectedVolume: null,
    });
  });

  it("samples both linked crosshairs in world space and keeps hover local", async () => {
    const addVolume = Niivue.prototype.addVolume;
    const install = vi.spyOn(Niivue.prototype, "addVolume").mockImplementation(function (
      this: Niivue,
      image,
    ) {
      addVolume.call(this, image);
      const extent = image.id === "A" ? 32 : 48;
      vi.mocked(this.frac2mm).mockImplementation(([x]) => [x * extent, 0, 0, 1]);
      vi.mocked(this.mm2frac).mockImplementation(([x]) => [x / extent, 0, 0]);
    });
    vi.mocked(NVImage.loadFromUrl).mockImplementation(async (options) => {
      const primary = String(options?.url).includes("/A/");
      const step = primary ? 4 : 6;
      return {
        id: primary ? "A" : "B",
        dimsRAS: [3, 8, 8, 8],
        matRAS: [],
        mm2vox: ([x]: number[]) => [x / step, 0, 0],
        vox2mm: ([x]: number[]) => [x * step, 0, 0],
        getValue: (x: number) => step * 10 + x,
      } as unknown as NVImage;
    });
    await act(async () => {
      renderComponent();
    });
    const primary = {
      id: "A",
      x: 1,
      y: 2,
      participantId: "A",
      subject: "A",
      session: "1",
      run: "1",
    };
    act(() => {
      useVisualizationStore.setState({ chartData: [primary], selectedPointId: primary.id });
      useVisualizationStore.getState().pinScan({ ...primary, id: "B", participantId: "B" });
    });
    const aReadout = await screen.findByTestId("primary-crosshair");
    const bReadout = screen.getByTestId("companion-crosshair");
    await waitFor(() =>
      expect(bReadout).toHaveTextContent("CBF 63 mL/100g/min | 16.0, 0.0, 0.0 mm"),
    );
    expect(aReadout).toHaveTextContent("CBF 44 mL/100g/min | 16.0, 0.0, 0.0 mm");
    const [a, b] = install.mock.contexts as Niivue[];
    expect(b.mm2frac).toHaveBeenCalledWith([16, 0, 0, 1], 0, true);

    const canvas = screen.getByTestId<HTMLCanvasElement>("niivue-canvas");
    canvas.width = canvas.height = 100;
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 100, 100));
    a.screenSlices = [
      { leftTopWidthHeight: [0, 0, 100, 100], axCorSag: 0 } as Niivue["screenSlices"][number],
    ];
    vi.spyOn(a, "canvasPos2frac").mockReturnValue([0.125, 0, 0]);
    fireEvent.pointerMove(canvas, { clientX: 10, clientY: 10 });
    await waitFor(() =>
      expect(screen.getByTestId("primary-hover")).toHaveTextContent("Hover: CBF 41"),
    );
    expect(screen.getByTestId("companion-hover")).toHaveTextContent("Hover: —");
    expect(aReadout).toHaveTextContent("CBF 44");
    expect(bReadout).toHaveTextContent("CBF 63");
    fireEvent.pointerLeave(canvas);
    expect(screen.getByTestId("primary-hover")).toHaveTextContent("Hover: —");

    // Exercise NiiVue's actual broadcast without requiring its WebGL location-event machinery.
    const companionCanvas = screen.getByTestId("companion-canvas");
    b.gl = { canvas: companionCanvas } as WebGL2RenderingContext;
    companionCanvas.tabIndex = 0;
    companionCanvas.focus();
    vi.spyOn(a, "createOnLocationChange").mockImplementation(() => a.onLocationChange(undefined));
    act(() => {
      b.scene.crosshairPos = [0.75, 0, 0];
      b.onLocationChange(undefined);
      b.sync();
    });
    expect(aReadout).toHaveTextContent("Crosshair: —");
    expect(bReadout).toHaveTextContent("CBF 66 mL/100g/min | 36.0, 0.0, 0.0 mm");

    fireEvent.click(screen.getByLabelText("Link navigation"));
    act(() => {
      a.scene.crosshairPos = [-1 / 32, 0, 0];
      a.onLocationChange(undefined);
    });
    expect(aReadout).toHaveTextContent("Crosshair: —");
    act(() => {
      a.scene.crosshairPos = [0.125, 0, 0];
      a.onLocationChange(undefined);
    });
    expect(aReadout).toHaveTextContent("CBF 41 mL/100g/min | 4.0, 0.0, 0.0 mm");
    expect(bReadout).toHaveTextContent("CBF 66 mL/100g/min | 36.0, 0.0, 0.0 mm");
  });

  it("links world navigation and shares only pinned numeric CBF windows", async () => {
    const install = vi.spyOn(Niivue.prototype, "addVolume");
    await act(async () => {
      renderComponent();
    });
    act(() => {
      const scan = {
        id: "A",
        x: 1,
        y: 2,
        participantId: "A",
        subject: "A",
        session: "1",
        run: "1",
      };
      useVisualizationStore.setState({ chartData: [scan], selectedPointId: "A" });
      useVisualizationStore.getState().pinScan(scan);
    });
    await waitFor(() => expect(install).toHaveBeenCalledTimes(2));
    const [a, b] = install.mock.contexts as Niivue[];
    await waitFor(() => expect(a.otherNV).toEqual([b]));
    expect(b.otherNV).toEqual([a]);
    expect(b.mm2frac).toHaveBeenCalledWith([12, 24, 36, 1], 0, true);
    expect(a.syncOpts).toEqual({ "2d": true, "3d": false });
    fireEvent.click(screen.getByLabelText("Link navigation"));
    expect(a.otherNV).toEqual([]);
    expect(b.otherNV).toEqual([]);
    await waitFor(() => expect(screen.getByLabelText("Share CBF window")).toBeEnabled());
    b.volumes[0].cal_min = 20;
    fireEvent.click(screen.getByLabelText("Share CBF window"));
    await waitFor(() => expect(a.volumes[0].cal_min).toBe(20));
    act(() => {
      a.volumes[0].cal_max = 70;
      a.onIntensityChange(a.volumes[0]);
    });
    await waitFor(() => expect(b.volumes[0].cal_max).toBe(70));
    act(() =>
      useVisualizationStore.setState({
        chartData: [
          { id: "B", x: 2, y: 3, participantId: "B", subject: "B", session: "1", run: "1" },
        ],
        selectedPointId: "B",
      }),
    );
    await waitFor(() => expect(install).toHaveBeenCalledTimes(3));
    expect(a.volumes[0].cal_min).toBe(20);
    expect(a.volumes[0].cal_max).toBe(70);
    act(() => {
      const project = useProjectStore.getState().project!;
      useProjectStore.setState({
        project: {
          ...project,
          uiState: {
            ...project.uiState,
            dataVis: { ...project.uiState.dataVis!, nvColormap: "hot" },
          },
        },
      });
    });
    expect(a.volumes[0].cal_min).toBe(20);
    expect(a.volumes[0].cal_max).toBe(70);
    expect(b.volumes[0].cal_min).toBe(20);
    expect(b.volumes[0].cal_max).toBe(70);
    fireEvent.change(screen.getByTestId("companion-mode"), { target: { value: "structural" } });
    await waitFor(() => expect(install).toHaveBeenCalledTimes(4));
    expect(b.volumes[0].cal_min).toBe(10);
    expect(screen.getByLabelText("Share CBF window")).toBeDisabled();
    act(() =>
      useVisualizationStore.getState().pinScan(useVisualizationStore.getState().chartData[0]),
    );
    expect(useVisualizationStore.getState().shareCbfWindow).toBe(false);
  });
});
