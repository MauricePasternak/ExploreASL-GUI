import { describe, expect, it } from "vitest";

import { cohensKappa, fleissKappa, formatKappa } from "./interRaterAgreement";

const participants = new Map(Object.entries({ a: "A", b: "A", c: "B", d: "B", e: "C" }));

describe("cohensKappa", () => {
  it("uses only subjectSessions rated by both reviewers", () => {
    const result = cohensKappa(
      { "sub-01": "pass", "sub-02": "fail", "sub-03": "pass" },
      { "sub-01": "pass", "sub-02": "fail", "sub-04": "fail" },
      new Map(Object.entries({ "sub-01": "01", "sub-02": "02" })),
    );

    expect(result).toEqual({
      kappa: 1,
      ci95Lower: null,
      ci95Upper: null,
      n: 2,
      agreementRate: 1,
    });
  });

  it("computes partial agreement across five complete ratings", () => {
    const result = cohensKappa(
      { a: "pass", b: "pass", c: "fail", d: "fail", e: "pass" },
      { a: "pass", b: "fail", c: "fail", d: "fail", e: "pass" },
      participants,
    );

    expect(result.n).toBe(5);
    expect(result.agreementRate).toBe(0.8);
    expect(result.kappa).toBeCloseTo(0.615_384_615_4, 10);
  });

  it("returns perfect kappa and CI for identical category-varying ratings", () => {
    const result = cohensKappa(
      { a: "pass", b: "fail", c: "pass", d: "fail" },
      { a: "pass", b: "fail", c: "pass", d: "fail" },
      participants,
    );

    expect(result).toEqual({
      kappa: 1,
      ci95Lower: 1,
      ci95Upper: 1,
      n: 4,
      agreementRate: 1,
    });
  });

  it("returns null kappa and CI for single-category ratings", () => {
    expect(cohensKappa({ a: "pass", b: "pass" }, { a: "pass", b: "pass" }, participants)).toEqual({
      kappa: null,
      ci95Lower: null,
      ci95Upper: null,
      n: 2,
      agreementRate: 1,
    });
  });

  it("returns zero kappa for all-pass versus all-fail ratings", () => {
    const result = cohensKappa({ a: "pass", b: "pass" }, { a: "fail", b: "fail" }, participants);

    expect(result.kappa).toBe(0);
    expect(result.agreementRate).toBe(0);
    expect(result.ci95Lower).toBeNull();
    expect(result.ci95Upper).toBeNull();
  });

  it("resamples whole participants with multiplicity regardless of input order", () => {
    const first = { a: "pass", b: "pass", c: "pass", d: "fail", e: "pass", f: "fail" } as const;
    const second = { a: "pass", b: "fail", c: "pass", d: "pass", e: "pass", f: "fail" } as const;
    const ids = new Map(Object.entries({ a: "A", b: "A", c: "B", d: "C", e: "D", f: "E" }));
    const result = cohensKappa(first, second, ids);

    // Drawing A repeats both visits. Of 1,972 defined draws, ranks 50 and 51 give -2/5 and -4/11.
    expect(result.kappa).toBeCloseTo(0.25, 10);
    expect(result.ci95Lower).toBeCloseTo(-0.39, 10);
    expect(result.ci95Upper).toBe(1);
    const reversed = Object.fromEntries(Object.entries(first).reverse());
    expect(cohensKappa(reversed, second, new Map([...ids].reverse()))).toEqual(result);
    ids.delete("b");
    expect(cohensKappa(first, second, ids)).toEqual({
      ...result,
      ci95Lower: null,
      ci95Upper: null,
    });
  });

  it("returns nullable kappa and CI with fewer than two complete ratings", () => {
    expect(cohensKappa({ a: "pass" }, { a: "pass" }, participants)).toEqual({
      kappa: null,
      ci95Lower: null,
      ci95Upper: null,
      n: 1,
      agreementRate: 1,
    });
  });
});

describe("fleissKappa", () => {
  it("computes a known three-reviewer partial-agreement value", () => {
    const verdicts = {
      reviewerA: { a: "pass", b: "pass", c: "fail", d: "fail" },
      reviewerB: { a: "pass", b: "fail", c: "fail", d: "pass" },
      reviewerC: { a: "pass", b: "fail", c: "fail", d: "fail" },
    } as const;
    const result = fleissKappa(verdicts, participants);

    expect(result.n).toBe(4);
    expect(result.agreementRate).toBe(0.5);
    expect(result.kappa).toBeCloseTo(11 / 35, 10);
    expect(result.ci95Lower).toBeCloseTo(-1 / 5, 10);
    expect(result.ci95Upper).toBeCloseTo(11 / 35, 10);
    const regrouped = new Map(Object.entries({ a: "A", b: "B", c: "A", d: "B" }));
    expect(fleissKappa(verdicts, regrouped)).toEqual({
      ...result,
      ci95Lower: expect.closeTo(-0.5, 10),
      ci95Upper: 1,
    });
  });

  it("returns perfect kappa and CI for category-varying unanimous ratings", () => {
    const votes = { a: "pass", b: "fail", c: "pass", d: "fail" } as const;
    const verdicts = { reviewerA: votes, reviewerB: votes, reviewerC: votes };

    expect(fleissKappa(verdicts, participants)).toEqual({
      kappa: 1,
      ci95Lower: 1,
      ci95Upper: 1,
      n: 4,
      agreementRate: 1,
    });
  });

  it("returns null kappa and CI for single-category ratings", () => {
    expect(
      fleissKappa(
        {
          reviewerA: { a: "pass", b: "pass" },
          reviewerB: { a: "pass", b: "pass" },
          reviewerC: { a: "pass", b: "pass" },
        },
        participants,
      ),
    ).toEqual({
      kappa: null,
      ci95Lower: null,
      ci95Upper: null,
      n: 2,
      agreementRate: 1,
    });
  });

  it("excludes subjectSessions missing any reviewer rating", () => {
    const result = fleissKappa(
      {
        reviewerA: { a: "pass", b: "fail", c: "pass" },
        reviewerB: { a: "pass", b: "fail", c: "fail" },
        reviewerC: { a: "pass", b: "fail" },
      },
      participants,
    );

    expect(result).toEqual({
      kappa: 1,
      ci95Lower: null,
      ci95Upper: null,
      n: 2,
      agreementRate: 1,
    });
  });

  it("returns no included ratings for fewer than two reviewers", () => {
    expect(fleissKappa({ reviewerA: { a: "pass", b: "fail" } }, participants)).toEqual({
      kappa: null,
      ci95Lower: null,
      ci95Upper: null,
      n: 0,
      agreementRate: 0,
    });
  });

  it("rejects two-reviewer input because Fleiss kappa requires more than two reviewers", () => {
    expect(
      fleissKappa(
        {
          reviewerA: { a: "pass", b: "fail" },
          reviewerB: { a: "pass", b: "fail" },
        },
        participants,
      ),
    ).toEqual({
      kappa: null,
      ci95Lower: null,
      ci95Upper: null,
      n: 0,
      agreementRate: 0,
    });
  });
});

describe("formatKappa", () => {
  it("formats finite kappa and confidence interval to two decimals", () => {
    expect(formatKappa(0.82, 0.71, 0.9)).toBe("0.82 [0.71, 0.90]");
  });

  it("formats unavailable kappa as N/A", () => {
    expect(formatKappa(null, null, null)).toBe("N/A");
    expect(formatKappa(0, null, null)).toBe("0.00 (95% CI unavailable)");
  });
});
