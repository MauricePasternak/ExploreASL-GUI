import { describe, expect, it } from "vitest";

import { escapeCsvField, generateRatingsTable } from "./manifestCsvExport";
import { deriveReviewUnits } from "../stores/manifestStore";
import { projectFixture } from "../test/projectFixtures";
import type { SubjectInfo } from "../schemas/processingSchemas";

describe("escapeCsvField", () => {
  it.each([
    ["plain text", "plain text", ","],
    ["contains,comma", '"contains,comma"'],
    ['contains "quote"', '"contains ""quote"""'],
    ["line one\r\nline two", '"line one\nline two"'],
    ["line one\rline two", '"line one\nline two"'],
    ["line one\nline two", '"line one\nline two"'],
    ["=SUM(A1:A2)", "\t=SUM(A1:A2)"],
    ["+1", "\t+1"],
    ["-1", "\t-1"],
    ["@cmd", "\t@cmd"],
    ["=SUM(1,1)", '"\t=SUM(1,1)"'],
    ["=SUM(A1:A2)", '"\t=SUM(A1:A2)"', "\t"],
    ['É\t"note"\r\nnext,cell', '"É\t""note""\nnext,cell"', "\t"],
  ])("escapes %j as %j", (value, expected, delimiter = ",") => {
    expect(escapeCsvField(value, delimiter as "," | "\t" | undefined)).toBe(expected);
  });
});

describe("generateRatingsTable", () => {
  it("renders the common columns with a sole reviewer's final verdict", () => {
    const manifest = projectFixture("p", "Study", "/study").document.uiState.manifest!;
    manifest.reviewers = [{ id: "a", label: "First", createdAt: "2026-01-01" }];
    manifest.verdicts = { a: { visit: { status: "pass", notes: "looks good", setAt: 1 } } };
    const subjects: SubjectInfo[] = [
      {
        subjectSession: "visit",
        subject: "007",
        session: "01",
        hasStructural: true,
        hasASL: false,
        aslRuns: [],
      },
    ];
    const units = deriveReviewUnits(subjects, null, false);
    const csv = generateRatingsTable(manifest, subjects, units);
    expect(csv).toBe(
      "Subject,Session,Run,Scan files,Reviewer 1 (First) verdict,Reviewer 1 (First) reason,Reviewer 1 (First) comments,Initial agreement,Final verdict,Resolution reason,Resolution comments\n" +
        "007,01,,,pass,,looks good,,pass,,",
    );
    expect(generateRatingsTable(manifest, [], [])).toBe(csv.split("\n")[0]);
  });

  it("uses registry order and independent visit/run originals, agreement and adjudication", () => {
    const manifest = projectFixture("p", "Study", "/study").document.uiState.manifest!;
    manifest.reviewers = ["b", "a"].map((id) => ({ id, label: "Alex", createdAt: "2026-01-01" }));
    const pass = { status: "pass", setAt: 1 } as const;
    const fail = {
      status: "fail",
      reason: "motion",
      notes: '=É\t"note"\r\nnext,cell',
      setAt: 1,
    } as const;
    manifest.verdicts = {
      b: { visit: pass, noinfo: fail, partial: fail },
      a: { visit: pass, noinfo: pass },
    };
    manifest.runVerdicts = {
      b: { visit: { "1": fail, "2": fail } },
      a: { visit: { "1": { ...fail, reason: "dropout", notes: "" }, "2": pass } },
    };
    manifest.resolvedVerdicts = { noinfo: pass, partial: pass };
    manifest.resolvedRunVerdicts = {
      visit: { "2": { ...fail, reason: "artifact", notes: "resolution" } },
    };
    const subjects: SubjectInfo[] = [
      {
        subjectSession: "visit",
        subject: "007",
        session: "01",
        hasStructural: true,
        hasASL: true,
        aslRuns: ["2", "1", "2"],
        sourceFiles: [
          { relativeFilename: "sub-007/anat/sub-007_T1w.nii.gz" },
          { relativeFilename: "sub-007/perf/sub-007_m0scan.nii.gz" },
          { relativeFilename: "sub-007/perf/sub-007_run-01_echo-1_asl.nii.gz", aslRun: "1" },
          { relativeFilename: "sub-007/perf/sub-007_run-01_echo-2_asl.nii.gz", aslRun: "1" },
        ],
      },
    ];
    const units = deriveReviewUnits(subjects, null, false);
    const expected = [
      "Subject|Session|Run|Scan files|Reviewer 1 (Alex) verdict|Reviewer 1 (Alex) reason|Reviewer 1 (Alex) comments|Reviewer 2 (Alex) verdict|Reviewer 2 (Alex) reason|Reviewer 2 (Alex) comments|Initial agreement|Final verdict|Resolution reason|Resolution comments",
      "007|01||sub-007/anat/sub-007_T1w.nii.gz\nsub-007/perf/sub-007_m0scan.nii.gz|pass|||pass|||unanimous|pass||",
      `007|01|1|sub-007/perf/sub-007_run-01_echo-1_asl.nii.gz\nsub-007/perf/sub-007_run-01_echo-2_asl.nii.gz|fail|motion|${fail.notes}|fail|dropout||unanimous|fail||`,
      `007|01|2||fail|motion|${fail.notes}|pass|||split|fail|artifact|resolution`,
    ].map((row) => row.split("|"));
    for (const delimiter of [",", "\t"] as const) {
      expect(generateRatingsTable(manifest, subjects, units, delimiter)).toBe(
        expected
          .map((row) => row.map((cell) => escapeCsvField(cell, delimiter)).join(delimiter))
          .join("\n"),
      );
    }
    delete manifest.resolvedRunVerdicts.visit["2"];
    expect(generateRatingsTable(manifest, subjects, units)).toContain(",split,,,");
    for (const [subjectSession, qcState] of [
      ["noinfo", "no_info"],
      ["partial", "available"],
    ] as const) {
      const unit = { ...units[0], subjectSession, qcState };
      expect(generateRatingsTable(manifest, [], [unit]).split("\n").slice(1).join("\n")).toBe(
        `007,01,,,fail,motion,"\t=É\t""note""\nnext,cell",${qcState === "no_info" ? "pass" : ""},,,,,,`,
      );
    }
  });
});
