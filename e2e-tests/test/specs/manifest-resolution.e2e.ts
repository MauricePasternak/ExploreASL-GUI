import { $, $$, browser, expect } from "@wdio/globals";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import {
  MANIFEST_DISAGREEMENTS_ROUTE,
  MANIFEST_DISAGREEMENTS_SCENARIO,
  resetAndLoadScenario,
  resetToLanding,
} from "../support/application";

describe("Manifest verdict resolution", () => {
  afterEach(async () => {
    await resetToLanding();
  });

  async function textContent(selector: string): Promise<string> {
    return browser.execute(
      (target) => document.querySelector(target)?.textContent?.trim() ?? "",
      selector,
    );
  }

  async function waitForTextContent(selector: string, expected: string): Promise<void> {
    await browser.waitUntil(async () => (await textContent(selector)) === expected, {
      timeout: 15_000,
      interval: 100,
      timeoutMsg: `Expected ${selector} to contain ${expected}.`,
    });
  }

  it("resolves disagreements before preview and exports original and final ratings", async () => {
    const projectRoot = await resetAndLoadScenario(
      MANIFEST_DISAGREEMENTS_SCENARIO,
      MANIFEST_DISAGREEMENTS_ROUTE,
    );
    await expect($("[data-testid='verdict-resolution']")).toHaveText(
      expect.stringContaining("Verdict Resolution"),
    );

    const disagreementRows = await $$('[data-testid="verdict-resolution-table"] tbody tr');
    expect(disagreementRows).toHaveLength(3);
    await waitForTextContent("[data-testid='resolution-state-sub-02_01/run/2']", "Pending");
    await waitForTextContent("[data-testid='resolution-state-sub-01_01']", "Resolved");
    await waitForTextContent("[data-testid='resolution-state-sub-02_01']", "Pending");

    await waitForTextContent("[data-testid='view-images-sub-02_01']", "View Images/Reports");
    await waitForTextContent("[data-testid='view-qc-metrics-sub-02_01']", "QC Metrics");
    await waitForTextContent("[data-testid='view-logs-sub-02_01']", "View Logs");
    await expect($("[data-testid='resolution-next-button']")).toBeDisabled();

    await $("[data-testid='bulk-resolve-11111111-1111-4111-8111-111111111111']").click();

    await expect($("[data-testid='resolution-remaining']")).toHaveText(
      "All disagreements resolved",
    );
    await waitForTextContent("[data-testid='resolution-state-sub-02_01']", "Resolved");
    await waitForTextContent("[data-testid='resolution-state-sub-02_01/run/2']", "Resolved");
    await expect($("[data-testid='resolution-next-button']")).toBeEnabled();
    await $("[data-testid='resolution-next-button']").click();
    await expect($("[data-testid='manifest-preview']")).toBeDisplayed();
    await expect($("[data-testid='agreement-overall-table']")).toHaveText(
      expect.stringContaining("33% (1/3)"),
    );

    const path = join(projectRoot, "ratings.tsv");
    await $("[data-testid='export-ratings-path']").click();
    await $("[data-testid='export-ratings-path-input']").setValue(path);
    await $("[data-testid='export-ratings-path-confirm']").click();
    await $("[data-testid='export-ratings-path-dialog']").waitForExist({ reverse: true });

    // This fixture has one scan per run and no multiline fields.
    const [header, ...rows] = (await readFile(path, "utf8"))
      .split("\n")
      .map((row) => row.split("\t"));
    const columns = [
      "Subject",
      "Session",
      "Run",
      "Reviewer 1 (Reviewer A) verdict",
      "Reviewer 2 (Reviewer B) verdict",
      "Initial agreement",
      "Final verdict",
      "Resolution reason",
    ].map((name) => header.indexOf(name));
    expect(rows.map((row) => columns.map((column) => row[column]))).toEqual([
      ["01", "01", "", "pass", "fail", "split", "pass", ""],
      ["01", "01", "1", "pass", "pass", "unanimous", "pass", ""],
      ["02", "01", "", "fail", "pass", "split", "fail", "motion"],
      ["02", "01", "1", "pass", "pass", "unanimous", "pass", ""],
      ["02", "01", "2", "fail", "pass", "split", "fail", "motion"],
      ["03", "01", "", "pass", "pass", "unanimous", "pass", ""],
      ["03", "01", "1", "pass", "pass", "unanimous", "pass", ""],
    ]);
  });
});
