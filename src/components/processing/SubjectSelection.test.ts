import { describe, expect, it } from "vitest";
import {
  resolveLogBadge,
  resolveModuleDisplay,
  subjectLogErrorMap,
} from "./SubjectSelection.helpers";
import type { LogFileInfo } from "../../lib/logViewer";
import type { SubjectInfo, SubjectModuleStatus } from "../../schemas/processingSchemas";
import { indexSubjectStatuses } from "./subjectStatusIndex";

function makeLog(overrides: Partial<LogFileInfo> = {}): LogFileInfo {
  return {
    filename: "xASL_module_Structural_sub-001_01.log",
    module: "structural",
    subjectSession: "sub-001_01",
    run: undefined,
    hasError: false,
    ...overrides,
  };
}

const SUBJECT_INFO: SubjectInfo = {
  subjectSession: "sub-001_01",
  subject: "001",
  session: "01",
  hasStructural: true,
  hasASL: true,
  aslRuns: ["1"],
};

function makeStatus(overrides: Partial<SubjectModuleStatus> = {}): SubjectModuleStatus {
  return {
    subjectSession: "sub-001_01",
    module: "structural",
    status: "complete",
    completedSteps: ["999_ready"],
    locked: false,
    bids2legacyExists: true,
    ...overrides,
  };
}

describe("resolveLogBadge", () => {
  it("complete + no logs = no-logs", () => {
    expect(resolveLogBadge("complete", undefined)).toBe("no-logs");
    expect(resolveLogBadge("complete", [])).toBe("no-logs");
  });

  it("complete + logs (no errors) = logs", () => {
    expect(resolveLogBadge("complete", [makeLog()])).toBe("logs");
  });

  it("shows errors for a flagged log even when the module is complete", () => {
    expect(resolveLogBadge("complete", [makeLog(), makeLog({ hasError: true })])).toBe("errors");
  });

  it("flags the failed ASL run without marking the completed run's log", () => {
    const files = [
      makeLog({ module: "asl", run: "01", filename: "ASL_1.log" }),
      makeLog({ module: "asl", run: "02", filename: "ASL_2.log", hasError: true }),
    ];
    const index = indexSubjectStatuses([
      makeStatus({ module: "asl", run: "1" }),
      makeStatus({ module: "asl", run: "2", status: "incomplete" }),
    ]);
    expect(subjectLogErrorMap(files, index)).toEqual({ "ASL_1.log": false, "ASL_2.log": true });
    expect(subjectLogErrorMap(files, indexSubjectStatuses([]))["ASL_2.log"]).toBe(true);
    expect(subjectLogErrorMap([{ ...files[1], hasError: false }], index)["ASL_2.log"]).toBe(true);
  });

  it("incomplete + logs (mutex-only, hasError false) = errors", () => {
    expect(resolveLogBadge("incomplete", [makeLog({ hasError: false })])).toBe("errors");
  });

  it("incomplete + no logs = errors", () => {
    expect(resolveLogBadge("incomplete", undefined)).toBe("errors");
    expect(resolveLogBadge("incomplete", [])).toBe("errors");
  });

  it("pending + no logs = no-logs", () => {
    expect(resolveLogBadge("pending", undefined)).toBe("no-logs");
  });

  it("skipped + no logs = no-logs", () => {
    expect(resolveLogBadge("skipped", undefined)).toBe("no-logs");
  });

  it("outdated + logs = logs", () => {
    expect(resolveLogBadge("outdated", [makeLog()])).toBe("logs");
  });

  it("outdated + no logs = no-logs", () => {
    expect(resolveLogBadge("outdated", undefined)).toBe("no-logs");
  });
});

describe("resolveModuleDisplay", () => {
  const subject = { ...SUBJECT_INFO, aslRuns: ["01", "02"] };
  const first = makeStatus({ module: "asl", run: "1" });
  const second = makeStatus({ module: "asl", run: "ASL_2" });

  it("requires every expected ASL run regardless of row order or duplicate run labels", () => {
    const incomplete = { ...second, status: "incomplete" as const };
    for (const entries of [
      [first, incomplete],
      [incomplete, first],
      [first],
      [first, { ...first, run: "01" }],
      [first, makeStatus({ ...second, status: "pending" })],
    ]) {
      expect(resolveModuleDisplay(subject, "asl", indexSubjectStatuses(entries))).toBe(
        "incomplete",
      );
    }
    expect(resolveModuleDisplay(subject, "asl", indexSubjectStatuses([first, second]))).toBe(
      "complete",
    );
    expect(resolveModuleDisplay(subject, "asl", indexSubjectStatuses([]))).toBe("pending");
  });

  it("keeps outdated evidence on later runs when all runs have results", () => {
    for (const stale of [
      makeStatus({ ...second, status: "outdated" }),
      { ...second, bids2legacyExists: false },
    ]) {
      expect(resolveModuleDisplay(subject, "asl", indexSubjectStatuses([first, stale]))).toBe(
        "outdated",
      );
    }
  });

  it("marks completed structural status outdated when BIDS2Legacy subject-session lock is missing", () => {
    expect(
      resolveModuleDisplay(
        SUBJECT_INFO,
        "structural",
        indexSubjectStatuses([makeStatus({ bids2legacyExists: false })]),
      ),
    ).toBe("outdated");
  });

  it("marks completed ASL status outdated when BIDS2Legacy subject-session lock is missing", () => {
    expect(
      resolveModuleDisplay(
        SUBJECT_INFO,
        "asl",
        indexSubjectStatuses([makeStatus({ module: "asl", run: "1", bids2legacyExists: false })]),
      ),
    ).toBe("outdated");
  });

  it("keeps completed status when BIDS2Legacy subject-session lock exists", () => {
    expect(
      resolveModuleDisplay(
        SUBJECT_INFO,
        "structural",
        indexSubjectStatuses([makeStatus({ bids2legacyExists: true })]),
      ),
    ).toBe("complete");
  });

  it("does not convert pending or skipped modules to outdated", () => {
    expect(resolveModuleDisplay(SUBJECT_INFO, "structural", indexSubjectStatuses([]))).toBe(
      "pending",
    );
    expect(
      resolveModuleDisplay(
        { ...SUBJECT_INFO, hasStructural: false },
        "structural",
        indexSubjectStatuses([makeStatus({ bids2legacyExists: false })]),
      ),
    ).toBe("skipped");
  });
});
