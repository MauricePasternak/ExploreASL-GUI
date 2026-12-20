import { cleanup, render, screen } from "@testing-library/react";
import { TestMantineProvider as MantineProvider } from "../../test/render";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProcessingRunSnapshot, SubjectModuleStatus } from "../../schemas/processingSchemas";
import { processingSnapshot } from "../../test/processingFixtures";

let mockPhase = "running";
let mockSnapshot: ProcessingRunSnapshot | null;
let mockSubjectStatuses: SubjectModuleStatus[];
const defaultStatuses: SubjectModuleStatus[] = [
  {
    subjectSession: "sub-001_01",
    module: "structural",
    status: "complete",
    completedSteps: [],
    locked: false,
  },
  {
    subjectSession: "sub-002_01",
    module: "structural",
    status: "pending",
    completedSteps: [],
    locked: false,
  },
];

const mockState = () => ({
  processingPhase: mockPhase,
  subjectStatuses: mockSubjectStatuses,
  availableSubjects: [{ subjectSession: "sub-001_01", aslRuns: ["01", "02"] }],
  snapshot: mockSnapshot,
  activeRunId: mockSnapshot?.runId,
});

vi.mock("../../stores/processingStore", () => {
  const storeFn = (selector: (state: Record<string, unknown>) => unknown) => selector(mockState());
  storeFn.getState = () => mockState();
  return { useProcessingStore: storeFn };
});

const { default: ProcessingStatusBar } = await import("./ProcessingStatusBar");

function renderBar() {
  return render(
    <MantineProvider env="test">
      <ProcessingStatusBar />
    </MantineProvider>,
  );
}

describe("ProcessingStatusBar", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockPhase = "running";
    mockSubjectStatuses = defaultStatuses;
    mockSnapshot = null;
  });

  it("returns null when phase is idle", () => {
    mockPhase = "idle";
    renderBar();
    expect(screen.queryByTestId("processing-status-bar")).not.toBeInTheDocument();
  });

  it("shows per-module progress counts", () => {
    mockPhase = "running";
    renderBar();
    // Default mock has 2 sessions with only structural: 1 complete, 1 pending
    expect(screen.getByText(/Structural 1\/2/)).toBeInTheDocument();
  });

  it("counts an ASL session only after every discovered run completes", () => {
    const first = { ...defaultStatuses[0], module: "asl" as const, run: "1" };
    mockSubjectStatuses = [first];
    const view = renderBar();
    expect(screen.getByTestId("processing-status-bar-progress")).toHaveTextContent("ASL 0/1");
    for (const status of ["incomplete", "pending", "outdated", "complete"] as const) {
      mockSubjectStatuses = [first, { ...first, run: "ASL_2", status }];
      view.rerender(
        <MantineProvider env="test">
          <ProcessingStatusBar />
        </MantineProvider>,
      );
      expect(screen.getByTestId("processing-status-bar-progress")).toHaveTextContent(
        status === "complete" ? "ASL 1/1" : "ASL 0/1",
      );
    }
  });

  it("checks expected targets even before the active session is discovered", () => {
    const subjectSession = "sub-002_01";
    mockSnapshot = processingSnapshot({
      selectedModules: ["asl"],
      selectedSubjectSessions: [subjectSession],
      expectedTargets: [
        { module: "asl", subjectSession, run: "1", complete: true },
        { module: "asl", subjectSession, run: "2", complete: false },
      ],
    });
    mockSubjectStatuses = [{ ...defaultStatuses[0], subjectSession, module: "asl", run: "1" }];
    renderBar();
    expect(screen.getByTestId("processing-status-bar-progress")).toHaveTextContent("ASL 0/1");
  });

  it("shows per-module breakdown for multi-module statuses (regression: 8/16 bug)", () => {
    // 2 sessions × 2 modules = 4 entries; structural all complete, ASL all incomplete
    mockSubjectStatuses = [
      {
        subjectSession: "sub-001_01",
        module: "structural",
        status: "complete",
        completedSteps: [],
        locked: false,
      },
      {
        subjectSession: "sub-001_01",
        module: "asl",
        status: "incomplete",
        completedSteps: [],
        locked: false,
      },
      {
        subjectSession: "sub-002_01",
        module: "structural",
        status: "complete",
        completedSteps: [],
        locked: false,
      },
      {
        subjectSession: "sub-002_01",
        module: "asl",
        status: "incomplete",
        completedSteps: [],
        locked: false,
      },
    ];
    mockPhase = "failed";
    renderBar();
    // Should show per-module: "Structural 2/2 · ASL 0/2"
    expect(screen.getByText(/Structural 2\/2/)).toBeInTheDocument();
    expect(screen.getByText(/ASL 0\/2/)).toBeInTheDocument();
  });
});
