import { invoke } from "@tauri-apps/api/core";
import { readTextFile } from "@tauri-apps/plugin-fs";
import { exists } from "@tauri-apps/plugin-fs";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  deriveDisagreements,
  deriveReviewUnits,
  reviewerMode,
  useManifestStore,
} from "./manifestStore";
import {
  activateProjectLease,
  invalidateProjectLease,
  resetProjectLifecycleForTests,
} from "../lib/projectLifecycle";

const { mockGetState } = vi.hoisted(() => ({
  mockGetState: vi.fn(),
}));

function singleReviewerStaleVerdicts(): Set<string> {
  const stale = useManifestStore.getState().staleVerdicts;
  return stale["reviewer-a"];
}

vi.mock("./projectStore", () => ({
  useProjectStore: {
    getState: mockGetState,
  },
}));

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

describe("useManifestStore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetProjectLifecycleForTests();
    useManifestStore.setState({
      step: 0,
      filter: "all",
      staleVerdicts: {},
      priorModulesMtimes: {},
      qcData: null,
      qcLoaded: false,
      qcLoading: false,
      dataPar: null,
    });
    mockGetState.mockReturnValue({
      project: {
        projectMeta: { id: "project-a", rootPath: "/project-a" },
        uiState: {},
        mappingState: {},
      },
    });
  });

  afterEach(() => resetProjectLifecycleForTests());

  it("discards a late QC load after project replacement", async () => {
    activateProjectLease("same-id", "/project-a");
    let resolveQc!: (value: unknown) => void;
    vi.mocked(invoke).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveQc = resolve;
        }),
    );

    const load = useManifestStore.getState().loadQcData("/project-a", ["sub-01_01"], () => true);
    await vi.waitFor(() => expect(resolveQc).toBeTypeOf("function"));
    invalidateProjectLease();
    activateProjectLease("same-id", "/project-b");
    useManifestStore.getState().resetManifest();
    resolveQc({ "sub-01_01": { coverage: 90, motion: [] } });
    await load;

    expect(useManifestStore.getState().qcData).toBeNull();
  });

  it("discards a late dataPar read after project replacement", async () => {
    activateProjectLease("same-id", "/project-a");
    vi.mocked(exists).mockResolvedValueOnce(true);
    let resolveRead!: (value: string) => void;
    vi.mocked(readTextFile).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRead = resolve;
        }),
    );

    const load = useManifestStore.getState().loadDataPar("/project-a", () => true);
    await vi.waitFor(() => expect(resolveRead).toBeTypeOf("function"));
    invalidateProjectLease();
    activateProjectLease("same-id", "/project-b");
    useManifestStore.getState().resetManifest();
    resolveRead(JSON.stringify({ x: { oldProject: true } }));
    await load;

    expect(useManifestStore.getState().dataPar).toBeNull();
  });

  it("starts on step 0 by default", () => {
    expect(useManifestStore.getState().step).toBe(0);
  });

  it("setStep advances step", () => {
    useManifestStore.getState().setStep(1);
    expect(useManifestStore.getState().step).toBe(1);
  });

  it("starts with filter 'all'", () => {
    expect(useManifestStore.getState().filter).toBe("all");
  });

  it("setFilter changes filter", () => {
    useManifestStore.getState().setFilter("pass");
    expect(useManifestStore.getState().filter).toBe("pass");
  });

  it("resetStep returns to step 0", () => {
    useManifestStore.getState().setStep(1);
    useManifestStore.getState().resetStep();
    expect(useManifestStore.getState().step).toBe(0);
  });
});

describe("useManifestStore multi-reviewer derived state", () => {
  const reviewers = [
    { id: "reviewer-a", label: "Reviewer A", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "reviewer-b", label: "Reviewer B", createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "reviewer-c", label: "Reviewer C", createdAt: "2026-01-01T00:00:00.000Z" },
  ];

  function setManifestProject(manifest: Record<string, unknown>) {
    mockGetState.mockReturnValue({
      project: {
        projectMeta: { rootPath: "/test/root" },
        uiState: { manifest },
      },
    });
  }

  beforeEach(() => {
    useManifestStore.setState({
      staleVerdicts: {},
      priorModulesMtimes: {},
    });
  });

  it.each([
    [[reviewers[0]], "single"],
    [[reviewers[0], reviewers[1]], "multi"],
  ] as const)("derives %s reviewers as %s mode", (configuredReviewers, expectedMode) => {
    setManifestProject({ reviewers: configuredReviewers, verdicts: {} });

    expect(reviewerMode(mockGetState().project.uiState.manifest)).toBe(expectedMode);
  });

  it("reports deterministic status-only disagreements with complete full verdicts", () => {
    const pass = { status: "pass" as const, notes: "reviewed", setAt: 10 };
    const motionFail = { status: "fail" as const, reason: "motion" as const, setAt: 10 };
    const coverageFail = {
      status: "fail" as const,
      reason: "coverage" as const,
      notes: "edge",
      setAt: 11,
    };
    setManifestProject({
      reviewers: reviewers.slice(0, 3),
      verdicts: {
        "reviewer-a": {
          "sub-03_01": pass,
          "sub-01_01": pass,
          "sub-02_01": motionFail,
          "sub-04_01": pass,
        },
        "reviewer-b": {
          "sub-03_01": coverageFail,
          "sub-01_01": coverageFail,
          "sub-02_01": coverageFail,
          "sub-04_01": pass,
        },
        "reviewer-c": {
          "sub-03_01": pass,
          "sub-01_01": pass,
          "sub-02_01": motionFail,
        },
      },
    });

    const units = deriveReviewUnits(
      ["01", "02", "03", "04"].map((subject) => ({
        subjectSession: `sub-${subject}_01`,
        subject,
        session: "01",
        hasStructural: true,
        hasASL: subject === "01",
        aslRuns: ["1", "2", "2"],
      })),
      null,
      false,
    );
    expect(units).toHaveLength(6);
    expect(deriveDisagreements(mockGetState().project.uiState.manifest, units)).toEqual([
      {
        ...units[0],
        verdictsByReviewer: {
          "reviewer-a": pass,
          "reviewer-b": coverageFail,
          "reviewer-c": pass,
        },
      },
      {
        ...units[4],
        verdictsByReviewer: {
          "reviewer-a": pass,
          "reviewer-b": coverageFail,
          "reviewer-c": pass,
        },
      },
    ]);
    units[0].qcState = "no_info";
    expect(deriveDisagreements(mockGetState().project.uiState.manifest, units.slice(0, 4))).toEqual(
      [],
    );
  });

  it("computes indexed single-reviewer staleness from prior-module mtimes only", () => {
    setManifestProject({
      reviewers: [reviewers[0]],
      verdicts: {
        "reviewer-a": {
          "sub-01_01": { status: "pass", setAt: 10 },
          "sub-02_01": { status: "pass", setAt: 20 },
        },
      },
    });
    useManifestStore.setState({ priorModulesMtimes: { "sub-01_01": 10, "sub-02_01": 21 } });

    useManifestStore.getState().computeStaleVerdicts();

    expect(useManifestStore.getState().staleVerdicts).toEqual({
      "reviewer-a": new Set(["sub-02_01"]),
    });
  });

  it("computes every multi-reviewer stale slice independently", () => {
    setManifestProject({
      reviewers,
      verdicts: {
        "reviewer-a": { "sub-01_01": { status: "pass", setAt: 10 } },
        "reviewer-b": { "sub-01_01": { status: "pass", setAt: 20 } },
        "reviewer-c": {},
      },
      runVerdicts: { "reviewer-b": { "sub-01_01": { "2": { status: "pass", setAt: 10 } } } },
    });
    useManifestStore.setState({ priorModulesMtimes: { "sub-01_01": 20 } });

    useManifestStore.getState().computeStaleVerdicts();

    expect(useManifestStore.getState().staleVerdicts).toEqual({
      "reviewer-a": new Set(["sub-01_01"]),
      "reviewer-b": new Set(["sub-01_01/run/2"]),
      "reviewer-c": new Set(),
    });
  });
});

describe("useManifestStore staleness actions", () => {
  beforeEach(async () => {
    useManifestStore.setState({
      step: 0,
      filter: "all",
      staleVerdicts: {},
      priorModulesMtimes: {},
    });
    mockGetState.mockReturnValue({
      project: {
        projectMeta: { rootPath: "/test/root" },
        uiState: {
          manifest: {
            reviewers: [{ id: "reviewer-a" }],
            verdicts: {
              "reviewer-a": {
                "sub-A_01": { status: "pass" as const, setAt: 1700000000000 },
                "sub-B_01": {
                  status: "fail" as const,
                  reason: "motion" as const,
                  setAt: 1700000060000,
                },
              },
            },
          },
        },
      },
    });
    const { invoke } = await import("@tauri-apps/api/core");
    vi.mocked(invoke).mockResolvedValue({
      "sub-A_01": 1700000060000,
      "sub-B_01": 1700000060000,
    });
  });

  it("loadPriorModulesMtimes fetches mtimes and identifies stale verdicts", async () => {
    await useManifestStore.getState().loadPriorModulesMtimes([], () => true);
    expect(useManifestStore.getState().priorModulesMtimes).toEqual({
      "sub-A_01": 1700000060000,
      "sub-B_01": 1700000060000,
    });
    const stale = singleReviewerStaleVerdicts();
    expect(stale.has("sub-A_01")).toBe(true);
    expect(stale.has("sub-B_01")).toBe(false);
  });

  it("loadPriorModulesMtimes clears stale set when no verdicts exist", async () => {
    mockGetState.mockReturnValue({
      project: {
        projectMeta: { rootPath: "/test/root" },
        uiState: { manifest: { reviewers: [{ id: "reviewer-a" }], verdicts: {} } },
      },
    });
    await useManifestStore.getState().loadPriorModulesMtimes([], () => true);
    expect(useManifestStore.getState().staleVerdicts).toEqual({ "reviewer-a": new Set() });
  });

  it("loadPriorModulesMtimes no-ops when no project root", async () => {
    mockGetState.mockReturnValue({ project: null });
    await useManifestStore.getState().loadPriorModulesMtimes([], () => true);
    expect(useManifestStore.getState().staleVerdicts).toEqual({});
  });

  it("loadPriorModulesMtimes handles invoke errors gracefully", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.mocked(invoke).mockRejectedValueOnce(new Error("fs error"));
    await useManifestStore.getState().loadPriorModulesMtimes([], () => true);
    expect(useManifestStore.getState().staleVerdicts).toEqual({ "reviewer-a": new Set() });
    expect(warnSpy).toHaveBeenCalledWith(
      "[manifestStore] failed to read prior modules mtimes for staleness",
      expect.any(Error),
    );
    warnSpy.mockRestore();
  });

  it("uses the current reviewer mode when an mtime request fails", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    let rejectMtimes: (reason: Error) => void;
    vi.mocked(invoke).mockImplementationOnce(
      () =>
        new Promise<Record<string, number | null>>((_, reject) => {
          rejectMtimes = reject;
        }),
    );
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const load = useManifestStore.getState().loadPriorModulesMtimes(["sub-A_01"], () => true);
    mockGetState.mockReturnValue({
      project: {
        projectMeta: { rootPath: "/test/root" },
        uiState: {
          manifest: {
            reviewers: [
              { id: "reviewer-a", label: "Reviewer A", createdAt: "2026-01-01T00:00:00.000Z" },
              { id: "reviewer-b", label: "Reviewer B", createdAt: "2026-01-01T00:00:00.000Z" },
            ],
            verdicts: {},
          },
        },
      },
    });
    rejectMtimes!(new Error("fs error"));

    await load;

    expect(useManifestStore.getState().staleVerdicts).toEqual({
      "reviewer-a": new Set(),
      "reviewer-b": new Set(),
    });
    warnSpy.mockRestore();
  });

  it("loadPriorModulesMtimes unions explicit roster IDs with saved verdict IDs", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    vi.mocked(invoke).mockResolvedValue({
      "sub-A_01": 1700000060000,
      "sub-B_01": 1700000060000,
    });

    await useManifestStore.getState().loadPriorModulesMtimes(["sub-new_01"], () => true);

    expect(vi.mocked(invoke)).toHaveBeenCalledWith("read_prior_modules_mtimes", {
      projectRoot: "/test/root",
      subjectSessions: ["sub-new_01", "sub-A_01", "sub-B_01"],
    });
  });

  it("does not apply an mtime response after the project changes", async () => {
    const { invoke } = await import("@tauri-apps/api/core");
    let resolveMtimes: (mtimes: Record<string, number | null>) => void;
    vi.mocked(invoke).mockImplementationOnce(
      () =>
        new Promise<Record<string, number | null>>((resolve) => {
          resolveMtimes = resolve;
        }),
    );
    const load = useManifestStore.getState().loadPriorModulesMtimes(["sub-A_01"], () => true);
    useManifestStore.setState({
      priorModulesMtimes: { "sub-B_01": 20 },
      staleVerdicts: { "reviewer-a": new Set(["sub-B_01"]) },
    });

    mockGetState.mockReturnValue({
      project: {
        projectMeta: { rootPath: "/other/project" },
        uiState: {
          manifest: {
            reviewers: [{ id: "reviewer-a" }],
            verdicts: { "reviewer-a": { "sub-B_01": { status: "pass", setAt: 20 } } },
          },
        },
      },
    });
    resolveMtimes!({ "sub-A_01": 10 });
    await load;

    expect(useManifestStore.getState().priorModulesMtimes).toEqual({ "sub-B_01": 20 });
    expect(singleReviewerStaleVerdicts()).toEqual(new Set(["sub-B_01"]));
  });

  it("computeStaleVerdicts treats setAt:0 as unset, not stale", () => {
    mockGetState.mockReturnValue({
      project: {
        projectMeta: { rootPath: "/test/root" },
        uiState: {
          manifest: {
            reviewers: [{ id: "reviewer-a" }],
            verdicts: {
              "reviewer-a": {
                "sub-A_01": { status: "pass", setAt: 0 },
                "sub-B_01": { status: "pass", setAt: 1700000000000 },
              },
            },
          },
        },
      },
    });
    useManifestStore.setState({
      priorModulesMtimes: {
        "sub-A_01": 1700000060000,
        "sub-B_01": 1700000060000,
      },
    });
    useManifestStore.getState().computeStaleVerdicts();
    const stale = singleReviewerStaleVerdicts();
    expect(stale.has("sub-A_01")).toBe(false);
    expect(stale.has("sub-B_01")).toBe(true);
  });
});
