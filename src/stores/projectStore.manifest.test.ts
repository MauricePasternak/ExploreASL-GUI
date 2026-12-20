import { afterEach, describe, expect, it, vi } from "vitest";
import { useProjectStore } from "./projectStore";
import { projectFixture } from "../test/projectFixtures";
import { projectView } from "../schemas/project";

afterEach(() => vi.restoreAllMocks());

describe("projectStore reviewer manifest clients", () => {
  it("submits registered review actions without mutating the accepted cache locally", async () => {
    useProjectStore.setState({ project: projectView(projectFixture()) });
    const state = useProjectStore.getState();
    const submit = vi.spyOn(state, "submitEdit").mockResolvedValue();
    const before = state.project;
    await state.addReviewer();
    await state.removeReviewer("reviewer");
    await state.renameReviewer("reviewer", "Reader");
    await state.setActiveReviewerId("reviewer");
    await state.setManifestVerdict("sub-01_01", "pass");
    await state.setManifestVerdict(
      "sub-01_01",
      "fail",
      { reason: "motion", notes: "blur" },
      "reviewer",
      "2",
    );
    await state.removeManifestVerdict("sub-01_01", "reviewer", "2");
    await state.setResolvedVerdict("sub-01_01", "pass", undefined, "2");
    await state.removeResolvedVerdict("sub-01_01", "2");
    const review = {
      reference: { subjectSession: "sub-01_01", run: "1" },
      compared: { subjectSession: "sub-01_02", run: "2" },
      choice: "interpretable" as const,
      reason: "Comparable",
      referenceCompletion: { structural: null, asl: null },
      comparedCompletion: { structural: null, asl: null },
    };
    await state.savePairReview("reviewer", review, true);
    expect(submit.mock.calls.map(([edit]) => edit)).toEqual([
      { kind: "addReviewer" },
      { kind: "removeReviewer", id: "reviewer" },
      { kind: "renameReviewer", id: "reviewer", label: "Reader" },
      { kind: "activeReviewer", id: "reviewer" },
      {
        kind: "verdict",
        subjectSession: "sub-01_01",
        reviewerId: null,
        value: { status: "pass", setAt: 0 },
      },
      {
        kind: "verdict",
        subjectSession: "sub-01_01",
        reviewerId: "reviewer",
        run: "2",
        value: { status: "fail", reason: "motion", notes: "blur", setAt: 0 },
      },
      {
        kind: "verdict",
        subjectSession: "sub-01_01",
        reviewerId: "reviewer",
        run: "2",
        value: null,
      },
      {
        kind: "resolution",
        subjectSession: "sub-01_01",
        run: "2",
        value: { status: "pass", setAt: 0 },
      },
      { kind: "resolution", subjectSession: "sub-01_01", run: "2", value: null },
      { kind: "pairReview", reviewerId: "reviewer", review, reaffirm: true },
    ]);
    expect(useProjectStore.getState().project).toBe(before);
  });
});
