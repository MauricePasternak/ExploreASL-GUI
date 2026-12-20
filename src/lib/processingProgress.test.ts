import { expect, it } from "vitest";
import { processingProgress } from "./processingProgress";

it("reports ASL targets separately and drops provisional progress on native audit", () => {
  const first = { subjectSession: "sub-01_1", module: "asl" as const, run: "1", complete: true };
  const second = { ...first, run: "2", complete: false };
  const targets = [first, second];
  const live = processingProgress(targets, [
    { ...second, run: "ASL_02", status: "complete", completedSteps: [], locked: false },
  ]);
  expect(live.modules.asl).toEqual({ complete: 2, total: 2 });
  const settled = processingProgress(targets, []);
  expect(settled.modules.asl).toEqual({ complete: 1, total: 2 });
  expect(settled.targets[1]).toEqual(second);
});
