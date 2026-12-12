import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { TestMantineProvider as MantineProvider } from "../../test/render";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeMatlabProfile } from "../../test/profileFixtures";
import { PARAMETER_SWITCH_DEFAULTS } from "../../generated/bindings";
import type { DataParState } from "../../schemas/dataParSchema";
import { getProcessingPreflight } from "./ProcessingStatusAlert.helpers";

let mockConfig: Record<string, unknown> | null = null;
let mockDataPar: DataParState = {};
vi.mock("../../stores/projectStore", () => ({
  useProjectStore: {
    getState: () => ({
      project: { dataPar: mockDataPar, uiState: { processing: { config: mockConfig } } },
    }),
  },
}));
let mockAvailableSubjects: { subjectSession: string; module: string }[] = [];
let mockSubjectStatuses: { subjectSession: string; module: string }[] = [];
const validProfile = makeMatlabProfile({ id: "profile-1", label: "R2024a" });
let mockExecutionProfiles = [validProfile];
let mockProfileValidationState: Record<string, { valid: boolean; errors: string[] }> = {
  [validProfile.id]: { valid: true, errors: [] },
};

vi.mock("../../stores/processingStore", () => ({
  useProcessingStore: (selector: (state: Record<string, unknown>) => unknown) =>
    selector({
      config: mockConfig,
      availableSubjects: mockAvailableSubjects,
      subjectStatuses: mockSubjectStatuses,
    }),
}));

vi.mock("../../stores/globalStore", () => ({
  useGlobalStore: {
    getState: () => ({
      settings: {
        executionProfiles: mockExecutionProfiles,
      },
      profileValidationState: mockProfileValidationState,
      hasValidProfile: () =>
        mockExecutionProfiles.some(
          (profile) => mockProfileValidationState[profile.id]?.valid === true,
        ),
      getProfileById: (id: string) => mockExecutionProfiles.find((profile) => profile.id === id),
    }),
  },
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn((cmd: string) => {
    if (cmd === "get_cpu_cores") return Promise.resolve(8);
    return Promise.resolve(null);
  }),
}));

const ProcessingStatusAlertModule = await import("./ProcessingStatusAlert");
const ProcessingStatusAlert = ProcessingStatusAlertModule.default;

function renderAlert() {
  const result = getProcessingPreflight(
    (mockAvailableSubjects.length
      ? mockAvailableSubjects
      : [{ subjectSession: "sub-001_01" }]) as any,
    mockSubjectStatuses as any,
    8,
  );
  return render(
    <MantineProvider env="test">
      <ProcessingStatusAlert result={result} />
    </MantineProvider>,
  );
}

afterEach(() => {
  cleanup();
});

describe("ProcessingStatusAlert", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockConfig = null;
    mockDataPar = { ...PARAMETER_SWITCH_DEFAULTS };
    mockAvailableSubjects = [];
    mockSubjectStatuses = [];
    mockExecutionProfiles = [validProfile];
    mockProfileValidationState = { [validProfile.id]: { valid: true, errors: [] } };
  });

  describe("idle state", () => {
    it("shows grey idle state when no modules and no subjects selected", () => {
      mockConfig = {
        subjects: [],
        modules: [],
        selectedProfileId: validProfile.id,
        workers: 1,
      };
      renderAlert();
      const alert = screen.getByTestId("processing-status-alert");
      expect(alert.getAttribute("data-state")).toBe("idle");
      expect(alert).toHaveTextContent("Choose what you want to process.");
    });
  });

  describe("error state", () => {
    it("shows red error state when no modules selected", async () => {
      mockConfig = {
        subjects: ["sub-001_01"],
        modules: [],
        selectedProfileId: validProfile.id,
        workers: 1,
      };
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "error",
        );
      });
      expect(screen.getByText(/No processing modules selected/i)).toBeInTheDocument();
    });

    it("shows red error state when structural selected without subjects", async () => {
      mockConfig = {
        subjects: [],
        modules: ["structural"],
        selectedProfileId: validProfile.id,
        workers: 1,
      };
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "error",
        );
      });
      expect(screen.getByText(/No subjects selected/i)).toBeInTheDocument();
    });

    it("does NOT show subjects error when only population module selected", async () => {
      mockConfig = {
        subjects: [],
        modules: ["population"],
        selectedProfileId: validProfile.id,
        workers: 1,
      };
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "ready",
        );
      });
      expect(screen.queryByText(/No subjects selected/i)).not.toBeInTheDocument();
    });

    it("shows red error when no valid execution profile exists", async () => {
      mockExecutionProfiles = [];
      mockProfileValidationState = {};
      mockConfig = {
        subjects: ["sub-001_01"],
        modules: ["structural"],
        selectedProfileId: "",
        workers: 1,
      };
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "error",
        );
      });
      expect(screen.getByText(/No valid execution profile configured/i)).toBeInTheDocument();
    });

    it("shows red error when selected profile is invalid", async () => {
      mockProfileValidationState = {
        [validProfile.id]: { valid: false, errors: ["MATLAB executable not found"] },
      };
      mockConfig = {
        subjects: ["sub-001_01"],
        modules: ["structural"],
        selectedProfileId: validProfile.id,
        workers: 1,
      };
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "error",
        );
      });
      expect(screen.getByText(/Execution profile "R2024a" is invalid/i)).toBeInTheDocument();
    });

    it("shows red error when selected profile is missing", async () => {
      mockConfig = {
        subjects: ["sub-001_01"],
        modules: ["structural"],
        selectedProfileId: "missing-profile",
        workers: 1,
      };
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "error",
        );
      });
      expect(screen.getByText(/Selected execution profile not found/i)).toBeInTheDocument();
    });

    it("shows red error when worker count exceeds cores", async () => {
      mockConfig = {
        subjects: ["sub-001_01"],
        modules: ["structural"],
        selectedProfileId: validProfile.id,
        workers: 16,
      };
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "error",
        );
      });
      expect(screen.getByText(/exceeds available CPU cores/i)).toBeInTheDocument();
    });

    it("shows red error when population module selected with workers > 1", async () => {
      mockConfig = {
        subjects: [],
        modules: ["population"],
        selectedProfileId: validProfile.id,
        workers: 2,
      };
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "error",
        );
      });
      expect(screen.getByText(/Population module requires exactly 1 worker/i)).toBeInTheDocument();
    });

    it("shows red error when ASL module is selected and some selected subjects lack ASL data", async () => {
      mockConfig = {
        subjects: ["sub-001_01", "sub-002_01"],
        modules: ["asl"],
        selectedProfileId: validProfile.id,
        workers: 1,
      };
      mockAvailableSubjects = [
        { subjectSession: "sub-001_01", hasStructural: true, hasASL: true } as any,
        { subjectSession: "sub-002_01", hasStructural: true, hasASL: false } as any,
      ];
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "error",
        );
      });
      expect(
        screen.getByText(
          /Cannot run ASL module because some selected subjects lack ASL data: sub-002_01/i,
        ),
      ).toBeInTheDocument();
    });
  });

  describe("ASL input preflight", () => {
    const single = { relativeFilename: "sub-01_acq-singlePLD_asl.nii.gz", aslRun: "1" };
    const multi = {
      relativeFilename: "sub-01_acq-multiPLD_asl.nii.gz",
      aslRun: "1",
      multiPld: true,
    };
    const subject = {
      subject: "01",
      session: "1",
      subjectSession: "sub-01_1",
      hasASL: true,
      hasStructural: true,
      aslRuns: ["1"],
      sourceFiles: [single, multi],
    };
    beforeEach(() => {
      mockConfig = {
        subjects: [subject.subjectSession],
        modules: ["structural", "asl"],
        selectedProfileId: validProfile.id,
        workers: 1,
      };
    });

    it("blocks colliding acquisitions even though discovery reports only one run", () => {
      const result = getProcessingPreflight([subject], [], 8);
      expect(result?.ready).toBe(false);
      expect(result?.errors).toEqual([
        expect.stringMatching(/sub-01_1 \(ASL_1\).*run-1 and run-2/),
      ]);
      expect(result?.warnings).toEqual([expect.stringContaining("Multi-PLD")]);
    });

    it("warns without blocking distinct ASL runs when external quantification is off", () => {
      const separate = {
        ...subject,
        aslRuns: ["1", "2"],
        sourceFiles: [
          single,
          { ...multi, aslRun: "2" },
          { relativeFilename: "sub-01_T1w.nii", aslRun: null },
          { relativeFilename: "sub-01_m0scan.nii", aslRun: null },
        ],
      };
      const result = getProcessingPreflight([separate], [], 8);
      expect(result).toMatchObject({ ready: true, state: "warning" });
      expect(result?.warnings).toEqual([
        expect.stringMatching(/Multi-PLD.*external quantification/),
      ]);
      mockDataPar.bUseExternalQuantification = true;
      expect(getProcessingPreflight([separate], [], 8)?.state).toBe("ready");
    });

    it("ignores unselected sessions and non-ASL selections", () => {
      const selected = { ...subject, sourceFiles: [single] };
      const other = { ...subject, subject: "02", subjectSession: "sub-02_1" };
      expect(getProcessingPreflight([selected, other], [], 8)?.state).toBe("ready");
      mockConfig = { ...mockConfig, modules: ["structural"] };
      expect(getProcessingPreflight([subject], [], 8)?.state).toBe("ready");
    });
  });

  describe("warning state", () => {
    it("shows yellow warning when workers > subjects", async () => {
      mockConfig = {
        subjects: ["sub-001_01"],
        modules: ["structural"],
        selectedProfileId: validProfile.id,
        workers: 4,
      };
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "warning",
        );
      });
      expect(
        screen.getByText(/Only 1 worker will run for 1 selected session/i),
      ).toBeInTheDocument();
    });

    it("shows yellow warning for orphaned subjects in subjectStatuses", async () => {
      mockConfig = {
        subjects: ["sub-001_01"],
        modules: ["structural"],
        selectedProfileId: validProfile.id,
        workers: 1,
      };
      mockAvailableSubjects = [{ subjectSession: "sub-001_01", module: "structural" }];
      mockSubjectStatuses = [{ subjectSession: "sub-999_01", module: "structural" }];
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "warning",
        );
      });
      expect(
        screen.getByText(/session in earlier processing results is not in this project/i),
      ).toBeInTheDocument();
    });
  });

  describe("ready state", () => {
    it("shows green ready state when all checks pass", async () => {
      mockConfig = {
        subjects: ["sub-001_01"],
        modules: ["structural"],
        selectedProfileId: validProfile.id,
        workers: 1,
      };
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "ready",
        );
      });
      expect(screen.getByText(/Selection checks passed/i)).toBeInTheDocument();
    });

    it("does not show ready when warnings present", async () => {
      mockConfig = {
        subjects: ["sub-001_01"],
        modules: ["structural"],
        selectedProfileId: validProfile.id,
        workers: 4,
      };
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "warning",
        );
      });
      expect(screen.queryByText(/Selection checks passed/i)).not.toBeInTheDocument();
    });
  });

  describe("accepted switches", () => {
    it("retains Parameters confirmation guidance for missing choices", () => {
      mockDataPar = {};
      mockConfig = {
        subjects: [],
        modules: [],
        selectedProfileId: validProfile.id,
        workers: 1,
      };
      mockConfig.modules = ["structural"];
      renderAlert();
      expect(screen.getByTestId("processing-status-alert")).toHaveTextContent(
        /confirm.*Parameters/,
      );
    });
  });

  describe("global store profiles empty edge case", () => {
    it("shows error when no profiles exist even if config.selectedProfileId is set", async () => {
      mockExecutionProfiles = [];
      mockProfileValidationState = {};
      mockConfig = {
        subjects: ["sub-001_01"],
        modules: ["structural"],
        selectedProfileId: "stale-profile",
        workers: 1,
      };
      renderAlert();
      await waitFor(() => {
        expect(screen.getByTestId("processing-status-alert").getAttribute("data-state")).toBe(
          "error",
        );
      });
      expect(screen.getByText(/No valid execution profile configured/i)).toBeInTheDocument();
    });
  });

  describe("config null", () => {
    it("renders nothing when config is null", () => {
      mockConfig = null;
      renderAlert();
      expect(screen.queryByTestId("processing-status-alert")).not.toBeInTheDocument();
    });
  });
});
