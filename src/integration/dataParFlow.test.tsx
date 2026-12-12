import { act, cleanup, fireEvent, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { activateProjectLease, resetProjectLifecycleForTests } from "../lib/projectLifecycle";
import { projectFixture } from "../test/projectFixtures";
import { PARAMETER_SWITCH_DEFAULTS } from "../generated/bindings";
import { renderWithMantine } from "../test/render";

import DataParEditor from "../components/parameters/DataParEditor";
import { assembleDataPar } from "../lib/assembleDataPar";
import type { DataParState } from "../schemas/dataParSchema";
import {
  acceptedDataPar,
  DEFAULT_ADVANCED_VISIBILITY,
  useDataParStore,
} from "../stores/dataParStore";
import { useProjectStore } from "../stores/projectStore";

afterEach(() => {
  cleanup();
  useProjectStore.getState().cancelAutosave();
  resetProjectLifecycleForTests();
});

beforeEach(() => {
  useDataParStore.getState().resetDataPar();
  useProjectStore.setState(useProjectStore.getInitialState(), true);
  useProjectStore.getState().acceptSnapshot(projectFixture());
  activateProjectLease("project-1", "/project");
  vi.mocked(invoke).mockReset();
});

// ---------------------------------------------------------------------------
// 8.1 — End-to-end parameter flow
// ---------------------------------------------------------------------------

describe("native accepted parameter flow", () => {
  it("submits Quality zero before immediate phase navigation and preserves scientific output", async () => {
    const fields: DataParState = {
      M0: "UseControlAsM0",
      bTopUp: true,
      Lambda: 0.9,
      Atlases: ["MNI_Structural"],
      WMHsegmAlg: "LGA",
      bRunLongReg: 1,
      nCompartments: 2,
      bRegisterM02ASL: 0,
      ExternalQuantificationSmoothGaussianMM: [5.5, 5, 1.5],
      bAutomaticallyDetectFSL: false,
      SpikeRemovalAbsoluteThreshold: 0,
    };
    const before = projectFixture();
    before.document.dataPar = fields;
    useProjectStore.getState().acceptSnapshot(before);
    const pvc = { ...projectFixture(), acceptedRevision: 1 };
    pvc.document.dataPar = { ...PARAMETER_SWITCH_DEFAULTS, ...fields };
    const accepted = { ...projectFixture(), acceptedRevision: 2 };
    accepted.document.dataPar = { ...pvc.document.dataPar, Quality: 0 };
    const navigated = {
      ...accepted,
      acceptedRevision: 3,
      document: {
        ...accepted.document,
        projectMeta: { ...accepted.document.projectMeta, currentPhase: "processing" as const },
      },
    };
    vi.mocked(invoke)
      .mockResolvedValueOnce(pvc)
      .mockResolvedValueOnce(accepted)
      .mockResolvedValueOnce(navigated)
      .mockResolvedValueOnce({ ...navigated, persistedRevision: 3 });
    const { container, unmount } = renderWithMantine(<DataParEditor />);
    const w = within(container);
    fireEvent.click(w.getByRole("button", { name: "ASL Processing" }));
    expect(w.getByTestId("field-bPVCNativeSpace")).not.toBeChecked();
    expect(acceptedDataPar().bPVCNativeSpace).toBeUndefined();
    expect(invoke).not.toHaveBeenCalled();
    fireEvent.click(w.getByTestId("datapar-confirm-switches"));
    await vi.waitFor(() => expect(acceptedDataPar().bPVCNativeSpace).toBe(0));
    expect(invoke).toHaveBeenNthCalledWith(
      1,
      "accept_project_edit",
      expect.objectContaining({
        edit: expect.objectContaining({
          kind: "parameters",
          values: { ...PARAMETER_SWITCH_DEFAULTS, ...fields },
        }),
      }),
    );
    expect(w.queryByTestId("datapar-switch-confirmation")).not.toBeInTheDocument();
    fireEvent.click(w.getByRole("button", { name: "General Settings" }));
    fireEvent.click(w.getByTestId("field-Quality"));
    fireEvent.click(w.getByRole("option", { name: "Low quality (fast try-out)" }));
    const navigation = useProjectStore
      .getState()
      .setPhase("processing")
      .then(() => useProjectStore.getState().saveProject());
    unmount();
    await navigation;
    expect(vi.mocked(invoke).mock.calls.map(([command]) => command)).toEqual([
      "accept_project_edit",
      "accept_project_edit",
      "accept_project_edit",
      "save_project",
    ]);
    expect(invoke).toHaveBeenNthCalledWith(
      2,
      "accept_project_edit",
      expect.objectContaining({
        edit: expect.objectContaining({
          kind: "parameters",
          values: { ...PARAMETER_SWITCH_DEFAULTS, ...fields, Quality: 0 },
        }),
      }),
    );
    expect(useProjectStore.getState().isDirty).toBe(false);
    expect(acceptedDataPar()).toEqual({ ...PARAMETER_SWITCH_DEFAULTS, ...fields, Quality: 0 });
    expect(assembleDataPar(acceptedDataPar()).x).toMatchObject({
      WMHsegmAlg: "LGA",
      modules: {
        bRunLongReg: 1,
        asl: {
          bRegisterM02ASL: 0,
          bTopUp: true,
          ExternalQuantificationSmoothGaussianMM: [5.5, 5, 1.5],
          SpikeRemovalAbsoluteThreshold: 0,
        },
      },
      Q: { M0: "UseControlAsM0", Lambda: 0.9, nCompartments: 2 },
      S: { Atlases: ["MNI_Structural"] },
      settings: { Quality: 0 },
      external: { bAutomaticallyDetectFSL: false },
    });
    expect(
      assembleDataPar(acceptedDataPar()).x.modules?.asl?.SpikeRemovalThreshold,
    ).toBeUndefined();
  });

  it("saves a focused M0 scale factor as a number and unsets it on explicit clear", async () => {
    const { container } = renderWithMantine(<DataParEditor />);
    const w = within(container);
    fireEvent.click(w.getByTestId("datapar-m0-toggle"));
    const scale = w.getByTestId("field-M0_GMScaleFactor");
    scale.focus();
    fireEvent.change(scale, { target: { value: "0." } });
    await expect(useProjectStore.getState().flushEdits()).rejects.toThrow(/M0 grey-matter scale/);
    expect(invoke).not.toHaveBeenCalled();
    expect(scale).toHaveValue("0.");

    const accepted = { ...projectFixture(), acceptedRevision: 1 };
    accepted.document.dataPar = { M0_GMScaleFactor: 0.9 };
    vi.mocked(invoke)
      .mockResolvedValueOnce(accepted)
      .mockResolvedValueOnce({ ...accepted, persistedRevision: 1 });
    fireEvent.change(scale, { target: { value: "0.90" } });
    await act(() => useProjectStore.getState().saveProject());
    expect(scale).toHaveFocus();
    expect(scale).toHaveValue("0.90");
    expect(invoke).toHaveBeenNthCalledWith(
      1,
      "accept_project_edit",
      expect.objectContaining({
        edit: expect.objectContaining({ values: { M0_GMScaleFactor: 0.9 } }),
      }),
    );
    expect(invoke).toHaveBeenLastCalledWith("save_project", { generation: 1 });
    expect(useProjectStore.getState().isDirty).toBe(false);

    const pulses = w.getByTestId("field-BackgroundSuppressionNumberPulses");
    act(() => pulses.focus());
    expect(pulses).toHaveFocus();
    expect(scale).toHaveValue("0.9");

    vi.mocked(invoke).mockResolvedValueOnce({ ...projectFixture(), acceptedRevision: 2 });
    fireEvent.change(scale, { target: { value: "" } });
    await act(() => useProjectStore.getState().flushEdits());
    expect(scale).toHaveValue("");
    expect(invoke).toHaveBeenLastCalledWith(
      "accept_project_edit",
      expect.objectContaining({ edit: expect.objectContaining({ values: {} }) }),
    );
  });

  it("keeps custom M0 local until numeric and blocks a cleared draft even after a pending edit", async () => {
    const before = projectFixture();
    before.document.dataPar = { M0: "Absent" };
    useProjectStore.getState().acceptSnapshot(before);
    const { container } = renderWithMantine(<DataParEditor />);
    const w = within(container);
    fireEvent.click(w.getByTestId("datapar-m0-toggle"));
    fireEvent.click(w.getByTestId("field-M0"));
    fireEvent.click(w.getByRole("option", { name: "Custom value" }));
    const custom = w.getByTestId("field-M0-custom");
    expect(custom).toHaveValue("");
    expect(custom).toBeInvalid();
    await expect(useProjectStore.getState().flushEdits()).rejects.toThrow(/custom M0/);
    expect(acceptedDataPar().M0).toBe("Absent");
    expect(invoke).not.toHaveBeenCalled();

    const accepted = { ...projectFixture(), acceptedRevision: 1 };
    accepted.document.dataPar = { M0: 4.5 };
    vi.mocked(invoke).mockResolvedValueOnce(accepted);
    fireEvent.change(custom, { target: { value: "4.50" } });
    fireEvent.change(custom, { target: { value: "" } });
    await expect(useProjectStore.getState().saveProject()).rejects.toThrow(/custom M0/);
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith(
      "accept_project_edit",
      expect.objectContaining({ edit: expect.objectContaining({ values: { M0: 4.5 } }) }),
    );
    expect(acceptedDataPar().M0).toBe(4.5);
    expect(custom).toHaveValue("");
    expect(w.getByTestId("datapar-draft-error")).toHaveTextContent(/choose another M0 source/);

    vi.mocked(invoke).mockResolvedValueOnce({ ...before, acceptedRevision: 2 });
    fireEvent.click(w.getByTestId("field-M0"));
    fireEvent.click(w.getByRole("option", { name: /Absent/ }));
    await act(() => useProjectStore.getState().flushEdits());
    expect(w.queryByTestId("field-M0-custom")).toBeNull();
    expect(w.queryByTestId("datapar-draft-error")).toBeNull();
    expect(acceptedDataPar().M0).toBe("Absent");
  });

  it("keeps unfinished input visible on blur and blocks Save locally until corrected", async () => {
    const before = projectFixture();
    before.document.uiState.datapar = {
      advancedVisibility: { ...DEFAULT_ADVANCED_VISIBILITY, showAdvancedQuantification: true },
    };
    useProjectStore.getState().acceptSnapshot(before);
    const editError = /Blood-brain partition coefficient.*complete number/;
    const { container } = renderWithMantine(<DataParEditor />);
    const w = within(container);
    fireEvent.click(w.getByRole("button", { name: "Quantification" }));
    fireEvent.change(w.getByTestId("field-Lambda"), { target: { value: "-" } });
    fireEvent.blur(w.getByTestId("field-Lambda"));
    expect(useDataParStore.getState().drafts).toEqual({ Lambda: "-" });
    expect(w.getByTestId("datapar-draft-error")).toHaveTextContent(editError);
    expect(acceptedDataPar()).toEqual({});
    expect(w.getByTestId("field-Lambda")).toHaveValue("-");
    await expect(useProjectStore.getState().saveProject()).rejects.toThrow(editError);
    expect(invoke).not.toHaveBeenCalled();
    const corrected = { ...projectFixture(), acceptedRevision: 1 };
    corrected.document.dataPar = { Lambda: 0.9 };
    corrected.document.uiState.datapar = before.document.uiState.datapar;
    vi.mocked(invoke)
      .mockResolvedValueOnce(corrected)
      .mockResolvedValueOnce({ ...corrected, persistedRevision: 1 });
    fireEvent.change(w.getByTestId("field-Lambda"), { target: { value: "0.9" } });
    await useProjectStore.getState().saveProject();
    expect(invoke).toHaveBeenLastCalledWith("save_project", {
      generation: before.activationGeneration,
    });
    expect(acceptedDataPar()).toEqual({ Lambda: 0.9 });
    expect(useProjectStore.getState().isDirty).toBe(false);
    expect(useDataParStore.getState().drafts).toEqual({});
    expect(w.queryByTestId("datapar-draft-error")).toBeNull();
    expect(w.getByTestId("field-Lambda")).toHaveValue("0.9");
  });

  it("keeps a trailing decimal comma-number draft visible and blocks flushing", async () => {
    const before = projectFixture();
    before.document.dataPar = {
      M0: "UseControlAsM0",
      BackgroundSuppressionNumberPulses: 2,
    };
    useProjectStore.getState().acceptSnapshot(before);
    const { container } = renderWithMantine(<DataParEditor />);
    const w = within(container);
    fireEvent.click(w.getByTestId("datapar-m0-toggle"));
    const input = w.getByTestId("field-BackgroundSuppressionPulseTime");
    fireEvent.change(input, { target: { value: "0." } });

    expect(input).toHaveValue("0.");
    expect(useDataParStore.getState().drafts.BackgroundSuppressionPulseTime).toBe("0.");
    expect(w.getByTestId("datapar-draft-error")).toHaveTextContent(/comma-separated list/);
    await expect(useProjectStore.getState().flushEdits()).rejects.toThrow(/comma-separated list/);
    expect(invoke).not.toHaveBeenCalled();
    expect(acceptedDataPar().BackgroundSuppressionPulseTime).toBeUndefined();
  });

  it("does not substitute zeros or atlas defaults for incomplete numeric arrays", async () => {
    const before = projectFixture();
    before.document.dataPar = {
      Atlases: ["Total"],
      TissueMasking: ["GM"],
      TissueThreshold: [0.4],
      bUseExternalQuantification: true,
    };
    before.document.uiState.datapar = {
      advancedVisibility: { ...DEFAULT_ADVANCED_VISIBILITY, showAdvancedQuantification: true },
    };
    useProjectStore.getState().acceptSnapshot(before);
    const { container } = renderWithMantine(<DataParEditor />);
    const w = within(container);
    fireEvent.click(w.getByTestId("datapar-quantification-toggle"));
    fireEvent.click(w.getByTestId("datapar-atlases-toggle"));
    const width = w.getByTestId("field-ExternalQuantificationSmoothGaussianMM-0");
    const threshold = w.getByTestId("field-TissueThreshold-Total");
    fireEvent.change(width, { target: { value: "1.50" } });
    fireEvent.change(threshold, { target: { value: "" } });
    expect(threshold).toHaveValue("");
    expect(w.getByTestId("datapar-draft-error")).toHaveTextContent(/smoothing.*three/);
    expect(w.getByTestId("datapar-draft-error")).toHaveTextContent(/threshold.*0 to 1/);
    await expect(useProjectStore.getState().flushEdits()).rejects.toThrow(/smoothing/);
    expect(invoke).not.toHaveBeenCalled();
    expect(acceptedDataPar()).toEqual(before.document.dataPar);

    const accepted = { ...projectFixture(), acceptedRevision: 1 };
    accepted.document.uiState.datapar = before.document.uiState.datapar;
    accepted.document.dataPar = { ...before.document.dataPar, TissueThreshold: [0] };
    vi.mocked(invoke).mockResolvedValueOnce(accepted);
    fireEvent.change(threshold, { target: { value: "0.00" } });
    await expect(useProjectStore.getState().flushEdits()).rejects.toThrow(/smoothing/);
    expect(invoke).toHaveBeenCalledWith(
      "accept_project_edit",
      expect.objectContaining({
        edit: expect.objectContaining({ values: accepted.document.dataPar }),
      }),
    );
    expect(threshold).toHaveValue("0.00");
    vi.mocked(invoke).mockResolvedValueOnce(accepted);
    fireEvent.change(width, { target: { value: "" } });
    await act(() => useProjectStore.getState().flushEdits());
    expect(w.queryByTestId("datapar-draft-error")).toBeNull();
    expect(acceptedDataPar().ExternalQuantificationSmoothGaussianMM).toBeUndefined();
  });
});
