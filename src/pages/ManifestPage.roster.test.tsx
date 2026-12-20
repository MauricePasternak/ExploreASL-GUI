import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { invoke } from "@tauri-apps/api/core";
import { exists, readTextFile } from "@tauri-apps/plugin-fs";
import { afterEach, expect, it, vi } from "vitest";
import { StrictMode } from "react";
import { activateProjectLease, resetProjectLifecycleForTests } from "../lib/projectLifecycle";
import type { SubjectInfo, SubjectModuleStatus } from "../schemas/processingSchemas";
import { projectView } from "../schemas/project";
import { useManifestStore } from "../stores/manifestStore";
import { useProcessingStore } from "../stores/processingStore";
import { useProjectStore } from "../stores/projectStore";
import { projectFixture } from "../test/projectFixtures";
import { TestMantineProvider } from "../test/render";
import ManifestPage from "./ManifestPage";

afterEach(() => {
  cleanup();
  resetProjectLifecycleForTests();
  useManifestStore.getState().resetManifest();
  useProcessingStore.getState().hydrateProcessing();
  useProjectStore.setState({ project: null, loaded: false, draftErrors: {} });
  vi.mocked(invoke).mockReset();
  vi.mocked(exists).mockReset();
  vi.mocked(readTextFile).mockReset();
});

it("scans once per entry and checks QC and staleness against the fresh 1,000-subject roster", async () => {
  const subjects: SubjectInfo[] = Array.from({ length: 1001 }, (_, i) => {
    const subject = String(i).padStart(4, "0");
    return {
      subject,
      subjectSession: `sub-${subject}_01`,
      session: "01",
      hasStructural: true,
      hasASL: true,
      aslRuns: ["1"],
    };
  });
  const original = subjects.slice(1);
  const updated = subjects.slice(0, -1);
  const newVisit = updated[0].subjectSession;
  const snapshot = projectFixture();
  const manifest = snapshot.document.uiState.manifest;
  manifest.verdicts[manifest.reviewers[0].id] = Object.fromEntries(
    original.map(({ subjectSession }) => [subjectSession, { status: "pass", setAt: 1 }]),
  );
  manifest.runVerdicts = {
    [manifest.reviewers[0].id]: Object.fromEntries(
      original.map(({ subjectSession }) => [subjectSession, { "1": { status: "pass", setAt: 1 } }]),
    ),
  };
  activateProjectLease("project-1", "/project");
  useProjectStore.setState({ project: projectView(snapshot), loaded: true, draftErrors: {} });

  let resolveScan!: (roster: SubjectInfo[]) => void;
  let scan = new Promise<SubjectInfo[]>((resolve) => (resolveScan = resolve));
  vi.mocked(invoke).mockImplementation((command, args) => {
    if (command === "list_subjects") return scan;
    if (command === "get_all_subjects_qc") {
      const ids = (args as { subjectSessions: string[] }).subjectSessions;
      return Promise.resolve(
        Object.fromEntries(
          ids.map((id) => [
            id,
            { coverage: 95, spatialCov: null, motion: [], motionExclusionPct: null },
          ]),
        ),
      );
    }
    return Promise.resolve(command === "read_prior_modules_mtimes" ? {} : []);
  });
  const calls = (command: string) =>
    vi.mocked(invoke).mock.calls.filter(([name]) => name === command);
  const open = () =>
    render(
      <TestMantineProvider>
        <StrictMode>
          <ManifestPage />
        </StrictMode>
      </TestMantineProvider>,
    );

  const first = open();
  await waitFor(() => expect(calls("list_subjects").length).toBeGreaterThan(0));
  await act(async () => resolveScan(original));
  expect(screen.getByTestId("next-button")).toBeEnabled();
  expect.soft(calls("list_subjects")).toHaveLength(1);
  act(() => useManifestStore.getState().setStep(1));
  expect(screen.getByTestId("manifest-preview")).toBeInTheDocument();
  first.unmount();
  vi.mocked(invoke).mockClear();

  scan = new Promise<SubjectInfo[]>((resolve) => (resolveScan = resolve));
  open();
  await waitFor(() => expect(calls("list_subjects").length).toBeGreaterThan(0));
  expect.soft(calls("get_all_subjects_qc")).toHaveLength(0);
  expect.soft(screen.queryByTestId("verdict-control-sub-0001_01")).not.toBeInTheDocument();
  expect(screen.queryByTestId("manifest-preview")).not.toBeInTheDocument();
  expect.soft(screen.queryByTestId("next-button")).not.toBeEnabled();
  await act(async () => resolveScan(updated));

  expect(calls("list_subjects")).toHaveLength(1);
  expect.soft(calls("get_all_subjects_qc")).toEqual([
    [
      "get_all_subjects_qc",
      {
        projectRoot: "/project",
        subjectSessions: updated.map((subject) => subject.subjectSession),
      },
    ],
  ]);
  const mtimeIds = (calls("read_prior_modules_mtimes")[0]?.[1] as { subjectSessions?: string[] })
    ?.subjectSessions;
  expect.soft(mtimeIds).toContain(newVisit);
  expect.soft(screen.queryByTestId(`no-info-badge-${newVisit}`)).not.toBeInTheDocument();
  expect.soft(screen.queryByTestId(`verdict-control-${newVisit}`)).toBeInTheDocument();
  expect.soft(screen.getByTestId("next-button")).toBeDisabled();
  expect(useManifestStore.getState().step).toBe(0);
});

it.each(["empty", "error"])("handles fresh %s discovery", async (result) => {
  activateProjectLease("project-1", "/project");
  useProjectStore.setState({ project: projectView(projectFixture()), loaded: true });
  vi.mocked(invoke).mockImplementation((command) =>
    command === "list_subjects" && result === "error"
      ? Promise.reject(new Error("discovery failed"))
      : Promise.resolve([]),
  );
  await act(async () => {
    render(
      <TestMantineProvider>
        <ManifestPage />
      </TestMantineProvider>,
    );
  });
  if (result === "empty") {
    expect(screen.queryByTestId("manifest-qc-load-notice")).not.toBeInTheDocument();
    expect(screen.getByTestId("qc-filter-count-all")).toHaveTextContent("0");
    expect(screen.getByTestId("next-button")).toBeEnabled();
  } else {
    expect(screen.getByTestId("manifest-qc-load-notice")).toHaveTextContent(
      "Subject roster unavailable",
    );
    expect(screen.queryByTestId("qc-selection-table")).not.toBeInTheDocument();
    expect(screen.getByTestId("next-button")).toBeDisabled();
  }
});

it.each(["resolve", "reject"])(
  "ignores optional evidence from an obsolete same-project visit on %s",
  async (outcome) => {
    const subject: SubjectInfo = {
      subject: "01",
      subjectSession: "sub-01_01",
      session: "01",
      hasStructural: true,
      hasASL: true,
      aslRuns: [],
    };
    const cached: SubjectModuleStatus[] = (["structural", "asl"] as const).map((module) => ({
      subjectSession: subject.subjectSession,
      module,
      status: "complete",
      completedSteps: [],
      locked: false,
    }));
    const fresh = cached.map((status) => ({ ...status, status: "incomplete" as const }));
    const reads: { resolve: (raw: string) => void; reject: (error: Error) => void }[] = [];
    const locks: {
      resolve: (statuses: SubjectModuleStatus[]) => void;
      reject: (error: Error) => void;
    }[] = [];
    vi.mocked(exists).mockResolvedValue(true);
    vi.mocked(readTextFile).mockImplementation(
      () => new Promise((resolve, reject) => reads.push({ resolve, reject })),
    );
    vi.mocked(invoke).mockImplementation((command) => {
      if (command === "read_lock_status")
        return new Promise((resolve, reject) => locks.push({ resolve, reject }));
      if (command === "list_subjects") return Promise.resolve([subject]);
      if (command === "get_all_subjects_qc")
        return Promise.resolve({
          "sub-01_01": { coverage: 95, spatialCov: null, motion: [], motionExclusionPct: null },
        });
      return Promise.resolve([]);
    });
    activateProjectLease("project-1", "/project");
    useProjectStore.setState({ project: projectView(projectFixture()), loaded: true });
    useManifestStore.setState({ dataPar: { cached: true } });
    useProcessingStore.setState({ subjectStatuses: cached });
    const first = render(
      <TestMantineProvider>
        <ManifestPage />
      </TestMantineProvider>,
    );
    await waitFor(() => expect(reads).toHaveLength(1));
    first.unmount();
    render(
      <TestMantineProvider>
        <ManifestPage />
      </TestMantineProvider>,
    );
    await waitFor(() => expect(reads).toHaveLength(2));
    expect(screen.getByTestId("verdict-control-sub-01_01")).toBeInTheDocument();
    expect.soft(screen.getByTestId("bulk-mark-pass")).toBeDisabled();
    expect(screen.getByTestId("qc-structural-evidence-sub-01_01")).toHaveTextContent("pending");
    expect.soft(useManifestStore.getState().dataPar).toBeNull();
    expect(useProcessingStore.getState().subjectStatuses).toEqual(cached);
    await act(async () => {
      reads[1].resolve('{"subjectRegexp":"fresh"}');
      locks[1].resolve(fresh);
    });
    expect(screen.getByTestId("bulk-mark-pass")).toBeEnabled();
    await act(async () => {
      if (outcome === "resolve") {
        reads[0].resolve('{"subjectRegexp":"obsolete"}');
        locks[0].resolve(cached);
      } else {
        reads[0].reject(new Error("obsolete configuration failure"));
        locks[0].reject(new Error("obsolete status failure"));
      }
    });
    expect.soft(useManifestStore.getState().dataPar).toEqual({ subjectRegexp: "fresh" });
    expect(useProcessingStore.getState().subjectStatuses).toEqual(fresh);
  },
);
