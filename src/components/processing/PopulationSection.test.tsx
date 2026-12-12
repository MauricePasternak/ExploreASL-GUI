import { cleanup, render, screen } from "@testing-library/react";
import { TestMantineProvider as MantineProvider } from "../../test/render";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useProcessingStore } from "../../stores/processingStore";
import type { ProcessConfig } from "../../schemas/processingSchemas";
let mockConfig: ProcessConfig;
let mockAtlases: string[] = [];
import PopulationSection from "./PopulationSection";

// Mock tauri-apps core to avoid loading tauri native APIs in jsdom
vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

// Mock tauri-apps fs plugin to avoid loading tauri native APIs in jsdom
vi.mock("@tauri-apps/plugin-fs", () => ({
  exists: vi.fn().mockResolvedValue(false),
}));

vi.mock("../../stores/projectStore", () => ({
  useProjectStore: (selector: (state: Record<string, unknown>) => unknown) =>
    selector({
      project: {
        projectMeta: { rootPath: "/test/project" },
        dataPar: { Atlases: mockAtlases },
        uiState: { processing: { config: mockConfig } },
      },
    }),
}));

vi.mock("../../lib/logViewer", () => ({
  fetchModuleLogs: vi.fn().mockResolvedValue([]),
  fetchLogContent: vi.fn().mockResolvedValue({ lines: [], totalLines: 0, truncated: false }),
}));

function renderSection() {
  return render(
    <MantineProvider env="test">
      <PopulationSection {...useProcessingStore.getState()} logFiles={[]} />
    </MantineProvider>,
  );
}

afterEach(() => cleanup());

describe("PopulationSection", () => {
  beforeEach(() => {
    // Reset stores to default state
    mockConfig = {
      subjects: [],
      modules: [],
      selectedProfileId: "",
      workers: 4,
    };
    useProcessingStore.setState({
      availableSubjects: [],
      subjectStatuses: [],
    });

    mockAtlases = [];
  });

  it("renders eligibility summary", () => {
    useProcessingStore.setState({
      availableSubjects: [
        {
          subjectSession: "sub-01_01",
          subject: "sub-01",
          session: "01",
          hasStructural: true,
          hasASL: true,
          aslRuns: [],
        },
        {
          subjectSession: "sub-02_01",
          subject: "sub-02",
          session: "01",
          hasStructural: true,
          hasASL: true,
          aslRuns: [],
        },
        {
          subjectSession: "sub-03_01",
          subject: "sub-03",
          session: "01",
          hasStructural: true,
          hasASL: true,
          aslRuns: [],
        },
        {
          subjectSession: "sub-04_01",
          subject: "sub-04",
          session: "01",
          hasStructural: true,
          hasASL: true,
          aslRuns: [],
        },
        {
          subjectSession: "sub-05_01",
          subject: "sub-05",
          session: "01",
          hasStructural: true,
          hasASL: true,
          aslRuns: [],
        },
      ],
      subjectStatuses: [
        {
          subjectSession: "sub-01_01",
          module: "structural",
          status: "complete",
          completedSteps: [],
          locked: false,
        },
        {
          subjectSession: "sub-01_01",
          module: "asl",
          status: "complete",
          completedSteps: [],
          locked: false,
        },
        {
          subjectSession: "sub-02_01",
          module: "structural",
          status: "complete",
          completedSteps: [],
          locked: false,
        },
        {
          subjectSession: "sub-02_01",
          module: "asl",
          status: "complete",
          completedSteps: [],
          locked: false,
        },
        {
          subjectSession: "sub-03_01",
          module: "structural",
          status: "complete",
          completedSteps: [],
          locked: false,
        },
        {
          subjectSession: "sub-03_01",
          module: "asl",
          status: "incomplete",
          completedSteps: [],
          locked: false,
        },
      ],
    });

    renderSection();
    expect(screen.getByTestId("population-eligibility")).toHaveTextContent(
      "2 of 5 sessions ready for population analysis",
    );
  });

  it.each(["complete", "outdated"] as const)(
    "keeps a session eligible with one %s and one incomplete ASL run",
    (status) => {
      const subjectSession = "sub-01_01";
      const base = { subjectSession, completedSteps: [], locked: false };
      useProcessingStore.setState({
        availableSubjects: [
          {
            subjectSession,
            subject: "01",
            session: "01",
            hasStructural: true,
            hasASL: true,
            aslRuns: ["1", "2"],
          },
        ],
        subjectStatuses: [
          { ...base, module: "structural", status: "complete" },
          { ...base, module: "asl", run: "1", status },
          { ...base, module: "asl", run: "2", status: "incomplete" },
        ],
      });
      renderSection();
      expect(screen.getByTestId("population-checkbox")).toBeEnabled();
      expect(screen.getByTestId("population-eligibility-rule")).toHaveTextContent(
        "at least one ASL run is complete or outdated",
      );
    },
  );

  it("disables checkbox when structural is selected", () => {
    mockConfig = {
      subjects: [],
      modules: ["structural"],
      selectedProfileId: "",
      workers: 4,
    };
    useProcessingStore.setState({
      availableSubjects: [
        {
          subjectSession: "sub-01_01",
          subject: "sub-01",
          session: "01",
          hasStructural: true,
          hasASL: true,
          aslRuns: [],
        },
      ],
      subjectStatuses: [
        {
          subjectSession: "sub-01_01",
          module: "structural",
          status: "complete",
          completedSteps: [],
          locked: false,
        },
        {
          subjectSession: "sub-01_01",
          module: "asl",
          status: "complete",
          completedSteps: [],
          locked: false,
        },
      ],
    });

    renderSection();
    const checkbox = screen.getByTestId("population-checkbox");
    expect(checkbox).toBeDisabled();
  });

  it("disables checkbox when no subjects eligible", () => {
    useProcessingStore.setState({
      availableSubjects: [
        {
          subjectSession: "sub-01_01",
          subject: "sub-01",
          session: "01",
          hasStructural: true,
          hasASL: true,
          aslRuns: [],
        },
      ],
      subjectStatuses: [
        {
          subjectSession: "sub-01_01",
          module: "structural",
          status: "complete",
          completedSteps: [],
          locked: false,
        },
        {
          subjectSession: "sub-01_01",
          module: "asl",
          status: "incomplete",
          completedSteps: [],
          locked: false,
        },
      ],
    });

    renderSection();
    const checkbox = screen.getByTestId("population-checkbox");
    expect(checkbox).toBeDisabled();
  });

  it("renders atlas badges with display names", () => {
    mockAtlases = ["Total", "DeepWM"];

    renderSection();
    const badges = screen.getAllByTestId("population-atlas-badge");
    expect(badges).toHaveLength(2);
    expect(badges[0]).toHaveTextContent("Whole Brain Grey and White Matter");
    expect(badges[1]).toHaveTextContent("Deep White Matter");
  });

  it("shows 'No atlases configured' when atlases empty", () => {
    mockAtlases = [];

    renderSection();
    expect(screen.getByTestId("population-atlas-recap")).toHaveTextContent("No atlases configured");
  });

  it("falls back to raw name for unknown atlas codes", () => {
    mockAtlases = ["UnknownAtlas"];

    renderSection();
    const badges = screen.getAllByTestId("population-atlas-badge");
    expect(badges).toHaveLength(1);
    expect(badges[0]).toHaveTextContent("UnknownAtlas");
  });

  it("shows 'No Logs' text when no log files exist", () => {
    renderSection();
    expect(screen.getByTestId("population-no-logs")).toHaveTextContent("No Logs");
  });

  it("shows pending status icon when no population status exists", () => {
    useProcessingStore.setState({ subjectStatuses: [] });
    renderSection();
    expect(screen.getByTestId("population-status-pending")).toBeInTheDocument();
  });

  it("shows complete status icon when population is complete", () => {
    useProcessingStore.setState({
      subjectStatuses: [
        {
          subjectSession: "",
          module: "population",
          status: "complete",
          completedSteps: [],
          locked: false,
        },
      ],
    });
    renderSection();
    expect(screen.getByTestId("population-status-complete")).toBeInTheDocument();
  });

  it("shows in-progress status icon when population is incomplete", () => {
    useProcessingStore.setState({
      processingPhase: "running",
      subjectStatuses: [
        {
          subjectSession: "",
          module: "population",
          status: "incomplete",
          completedSteps: [],
          locked: true,
        },
      ],
    });
    renderSection();
    expect(screen.getByTestId("population-status-incomplete")).toBeInTheDocument();
  });

  it("shows stalled status icon when population is incomplete and phase is failed", () => {
    useProcessingStore.setState({
      processingPhase: "failed",
      subjectStatuses: [
        {
          subjectSession: "",
          module: "population",
          status: "incomplete",
          completedSteps: [],
          locked: true,
        },
      ],
    });
    renderSection();
    expect(screen.getByTestId("population-status-incomplete-stalled")).toBeInTheDocument();
  });
});
