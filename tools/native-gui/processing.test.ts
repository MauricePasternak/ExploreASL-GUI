import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { createServer } from "./server";
import { NativeGuiSession } from "./session";

test("processing waits distinguish timeout, a failed audit after exit 0, and a different run", async (t) => {
  const { server, shutdown } = createServer();
  const client = new Client({ name: "processing-test", version: "1" });
  const [left, right] = InMemoryTransport.createLinkedPair();
  await server.connect(left);
  await client.connect(right);
  const workspace = await mkdtemp(path.join(tmpdir(), "native-gui-processing-"));
  t.after(async () => {
    await shutdown();
    await client.close();
    await server.close();
    await rm(workspace, { recursive: true, force: true });
  });
  let status = { runId: "oxford", lifecycle: "running", availableAction: "stop" };
  t.mock.getter(NativeGuiSession.prototype, "browser", function (this: NativeGuiSession) {
    this.workspace = workspace;
    return { execute: async () => status } as unknown as NativeGuiSession["browser"];
  });
  async function wait(run_id: string) {
    const result = (await client.callTool({
      name: "wait_for_processing",
      arguments: { run_id, timeout_ms: 1 },
    })) as CallToolResult;
    assert.ok(!result.isError);
    const [item] = result.content;
    assert.equal(item.type, "text");
    return JSON.parse(item.text);
  }
  assert.deepEqual(await wait("oxford"), { reason: "timeout", ...status });
  const failure = {
    runId: "oxford",
    lifecycle: "failed",
    availableAction: "none",
    logicalExits: [{ workerId: "1", exitCode: 0 }],
    nativeError: { code: "targetAudit", message: "Missing ASL_2" },
  };
  status = failure;
  const log = path.join(workspace, "driver.log");
  await writeFile(log, "settlement error=targetAudit: Missing ASL_2");
  assert.deepEqual(await wait("oxford"), { reason: "terminal", ...failure });
  await writeFile(log, "next run");
  const diagnostics = await client.callTool({ name: "diagnostics", arguments: {} });
  assert.match(JSON.stringify(diagnostics.content), /failed its target audit/);
  assert.equal((await wait("previous")).reason, "run_changed");
});
