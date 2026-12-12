import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type {
  CallToolResult,
  ServerNotification,
  ServerRequest,
} from "@modelcontextprotocol/sdk/types.js";
import type { RequestHandlerExtra } from "@modelcontextprotocol/sdk/shared/protocol.js";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
  copyProject,
  inspectDom,
  NativeGuiSession,
  pageScript,
  PointSchema,
  SizeSchema,
} from "./session";
import { errorText, pngDimensions, saveArtifact } from "./diagnostics";

type Extra = RequestHandlerExtra<ServerRequest, ServerNotification>;
const selector = z
  .string()
  .min(1)
  .max(4096)
  .describe('Unique CSS selector, preferably [data-testid="..."].');
const point = PointSchema.describe(
  "CSS-pixel offset from target element's top-left, after scrolling. Not screenshot pixels.",
);
const text = (value: unknown): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(value) }],
});

async function processingStatus(gui: NativeGuiSession) {
  const status = await gui.browser.execute(() => {
    const debug = (
      window as unknown as {
        __DEBUG__?: {
          processingStatus?: { runId: string | null; lifecycle: string; availableAction: string };
        };
      }
    ).__DEBUG__;
    const status = debug?.processingStatus;
    if (!status)
      throw new Error("Processing diagnostics unavailable. Rebuild and relaunch the app.");
    return status;
  });
  // Remember failure hints before a retry displaces the log tail. Diagnostics are best-effort.
  if (status.lifecycle === "failed") await gui.readLogs().catch(() => undefined);
  return status;
}

export function createServer() {
  const server = new McpServer(
    { name: "exploreasl-native-gui", version: "0.1.0" },
    {
      instructions:
        "Controls disposable native Linux Tauri windows, not Chromium. Launch first, inspect, then reuse returned unique CSS selectors; do not guess path-dependent test IDs. After actions that change routes or steps, wait for a destination element before inspecting it. inspect never waits; wait visible/enabled does not guarantee clickability. On interaction failure, inspect the exact target with include_hidden and take a screenshot; do not blindly repeat clicks or add arbitrary sleeps. Failed input tools report input: not_sent (nothing was delivered) or possibly_sent (inspect before repeating; never retry blindly). Successful input returns observed route/focus/value, which later validation or formatting can still change. Launch uses an existing app build: after app edits, rebuild and close/relaunch; selector failures alone do not imply a stale build. Windows use private virtual displays by default; display: desktop explicitly uses the inherited graphical session. Launch defaults to vanilla settings for new sessions; profile_template seeds only execution profiles into a fresh workspace, and fresh starts an empty workspace. Each OpenCode session owns a separate window. Real filesystem is read-only; writable paths are returned by launch. Native dialogs are not automated; use the app's Enter path alternatives. Pointer offsets use CSS pixels, not screenshot pixels. Close when finished.",
    },
  );
  const sessions = new Map<string, { gui: NativeGuiSession; pending: Promise<unknown> }>();
  const closing = new AbortController();
  const inputTools = new Set(["click", "hover", "scroll", "drag", "fill", "select", "keys"]);

  function state(extra: Extra) {
    const id = extra._meta?.["ai.opencode/sessionID"];
    if (id !== undefined && (typeof id !== "string" || !id))
      throw new Error("Invalid OpenCode session metadata.");
    const key = id ?? "stdio-client";
    if (!sessions.has(key))
      sessions.set(key, { gui: new NativeGuiSession(), pending: Promise.resolve() });
    return sessions.get(key)!;
  }

  function register<S extends z.ZodRawShape>(
    name: string,
    description: string,
    inputSchema: S,
    run: (
      args: z.output<z.ZodObject<S>>,
      gui: NativeGuiSession,
      signal: AbortSignal,
    ) => Promise<CallToolResult>,
  ) {
    server.registerTool<z.ZodRawShape, z.ZodObject<S>>(
      name,
      { description, inputSchema: z.object(inputSchema) },
      async (args, extra) => {
        const session = state(extra);
        // Serialize only this window; separate agents remain independent.
        const result = session.pending
          .catch(() => {})
          .then(async () => {
            try {
              return await run(args as z.output<z.ZodObject<S>>, session.gui, extra.signal);
            } catch (error) {
              // Never re-enter tool dispatch or let evidence replace the original failure.
              const evidence =
                error instanceof Error && "evidence" in error
                  ? error.evidence
                  : await session.gui
                      .failureEvidence(
                        "selector" in args && typeof args.selector === "string"
                          ? args.selector
                          : undefined,
                      )
                      .catch((captureError: unknown) => ({
                        unavailable: errorText(captureError),
                      }));
              return {
                ...text({
                  error: String(error instanceof Error ? error.message : error),
                  ...(inputTools.has(name)
                    ? {
                        input:
                          error instanceof Error && "inputSent" in error
                            ? "possibly_sent"
                            : "not_sent",
                      }
                    : {}),
                  evidence,
                }),
                isError: true,
              };
            }
          });
        session.pending = result;
        return result;
      },
    );
  }

  register(
    "launch",
    "Launch separate native window with isolated settings, private D-Bus, authenticated virtual display and read-only host filesystem. display: desktop opts into the inherited desktop instead. Default relaunch preserves settings; fresh forces vanilla, profile_template starts fresh with saved profiles and normal validation. Close current window before switching. Uses existing E2E_APP_PATH build; never rebuilds the app.",
    {
      display: z
        .enum(["virtual", "desktop"])
        .optional()
        .describe(
          "Defaults to a private virtual display (no desktop login needed). Use desktop only for a visible window with current DISPLAY and XAUTHORITY.",
        ),
      fresh: z
        .boolean()
        .optional()
        .describe(
          "Start a new empty workspace instead of reusing saved settings. Previous workspace is retained.",
        ),
      profile_template: z
        .string()
        .trim()
        .min(1)
        .max(4096)
        .optional()
        .describe(
          "JSON file containing executionProfiles (for example saved settings.json); absolute or repository-relative path. Always starts a fresh workspace. Imports no other settings.",
        ),
      matlab_license: z
        .string()
        .trim()
        .max(4096)
        .startsWith("/")
        .optional()
        .describe(
          "Absolute path to one local MATLAB license file. Mounted read-only via MLM_LICENSE_FILE for this launch only.",
        ),
      window_size: SizeSchema.optional().describe(
        "Requested native window width/height, 1–4096 each. Not an exact CSS viewport; docked devtools and OS constraints may shrink it.",
      ),
      screen_size: SizeSchema.optional().describe(
        "Virtual framebuffer pixels, 1–4096 each; default 1920x1080. Select capacity at launch (e.g. 3840x2160 or 2160x3840). Virtual mode only.",
      ),
    },
    async (args, gui) => text(await gui.launch(args)),
  );

  register(
    "resize",
    "Resize native window via WebDriver; return observed window/CSS viewport/screen/DPR. Cannot exceed launch-time virtual screen capacity; close/relaunch explicitly for more. Does not resize desktop or emulate devices.",
    { ...SizeSchema.shape },
    async (args, gui) => text(await gui.resize(args)),
  );

  register(
    "diagnostics",
    "Read session workspace/driver status, live route/metrics when reachable, historical hints for this workspace, and bounded tails (16 KiB/100 lines each) of fixed own driver/native logs. Works before launch and after close/failure; no arbitrary path input.",
    {},
    async (_, gui) => text(await gui.diagnostics()),
  );

  register(
    "processing_status",
    "Read the attached processing run's native lifecycle, runId, logical exits, errors, module counts and first 50 targets. Live progress is provisional; terminal targets reflect native audit. savedPhase is project history only, not live state.",
    {},
    async (_, gui) => text(await processingStatus(gui)),
  );

  register(
    "wait_for_processing",
    "Wait for one observed runId. Returns the latest processing_status with reason terminal, action_required, run_changed or timeout. A timeout is normal: continue waiting with the same ID. Other controls on this window queue until the wait returns.",
    {
      run_id: z
        .string()
        .min(1)
        .max(128)
        .describe("runId returned by processing_status after Start."),
      timeout_ms: z
        .number()
        .int()
        .min(1)
        .max(900_000)
        .default(45_000)
        .describe("Use a duration shorter than the MCP client's request timeout."),
    },
    async ({ run_id, timeout_ms }, gui, signal) => {
      const stop = AbortSignal.any([signal, closing.signal]);
      const deadline = performance.now() + timeout_ms;
      while (!stop.aborted) {
        const status = await processingStatus(gui);
        if (status.runId !== run_id) return text({ reason: "run_changed", ...status });
        if (["completed", "failed", "cancelled", "interrupted"].includes(status.lifecycle))
          return text({ reason: "terminal", ...status });
        if (status.availableAction === "retryCleanup")
          return text({ reason: "action_required", ...status });
        const remaining = deadline - performance.now();
        if (remaining <= 0) return text({ reason: "timeout", ...status });
        await delay(Math.min(1000, remaining), undefined, { signal: stop });
      }
      throw new Error("Processing wait cancelled.");
    },
  );

  register(
    "close",
    "Gracefully close this session's project and native window. Refuses closure if project shutdown fails. Disposable files remain for inspection.",
    {},
    async (_, gui) => {
      await gui.close();
      return text({ closed: true, workspace: gui.workspace });
    },
  );

  register(
    "inspect",
    "Immediate read-only DOM inspection; never waits, scrolls or focuses. After navigation, wait for the destination element first. Compact by default: unique selectors, tag/role/label, short text and values (passwords redacted), and only true state flags (disabled, checked, focused, hidden, offscreen). Element filters suppress root text; omit filters for prose. geometry adds CSS bounds, scroll offsets and a center hit test; sampled hit testing does not guarantee clickability. Optional bounded computed styles/hidden elements.",
    {
      selector: z.string().min(1).max(4096).default("body"),
      geometry: z
        .boolean()
        .default(false)
        .describe("Add bounds, scroll offsets, visible/inViewport booleans and center hit test."),
      limit: z.number().int().min(1).max(500).default(150),
      styles: z
        .array(
          z
            .string()
            .min(1)
            .max(80)
            .regex(/^-{0,2}[a-z][a-z0-9-]*$/i),
        )
        .max(12)
        .default([])
        .describe(
          "At most 12 computed CSS property names; each returned value capped at 500 characters.",
        ),
      include_hidden: z.boolean().default(false),
      role: z.string().min(1).max(80).optional().describe("Filter by role."),
      label: z.string().min(1).max(200).optional().describe("Filter by label substring."),
      test_id: z.string().min(1).max(512).optional().describe("Filter by data-testid substring."),
      interactive: z.boolean().optional().describe("Only list interactive elements."),
    },
    async (args, gui) =>
      text(
        (await gui.browser.execute(pageScript(inspectDom), args.selector, {
          limit: args.limit,
          styles: args.styles,
          includeHidden: args.include_hidden,
          geometry: args.geometry,
          role: args.role,
          label: args.label,
          testId: args.test_id,
          interactive: args.interactive,
        })) as ReturnType<typeof inspectDom>,
      ),
  );

  register(
    "screenshot",
    "Return PNG image of native webview and save it inside disposable workspace. Native dialogs and window decorations are not included.",
    {},
    async (_, gui) => {
      const image = await gui.browser.takeScreenshot();
      const filename = await saveArtifact(
        gui.workspace!,
        `screenshots/${Date.now()}-${randomUUID()}.png`,
        Buffer.from(image, "base64"),
      );
      const metrics = await gui
        .metrics()
        .catch((error: unknown) => ({ unavailable: errorText(error) }));
      return {
        content: [
          { type: "image", data: image, mimeType: "image/png" },
          {
            type: "text",
            text: JSON.stringify({ path: filename, image: pngDimensions(image), metrics }),
          },
        ],
      };
    },
  );

  register(
    "click",
    "Click unique visible element, waiting for async appearance. Success confirms input, not navigation or async completion: wait for a destination element afterward. Returns route and focus observed immediately after input. Optional point targets a CSS-pixel offset from its top-left. Scrolls into view; real WebDriver input, no action retries.",
    { selector, point: point.optional() },
    async (args, gui) => {
      await gui.click(args.selector, args.point);
      return text({ clicked: args.selector, observed: await gui.observe() });
    },
  );

  register(
    "hover",
    "Move real mouse pointer over unique visible element, optionally at a CSS-pixel offset from top-left. Scrolls target into view; does not click or focus.",
    { selector, point: point.optional() },
    async (args, gui) => {
      const target = await gui.hover(args.selector, args.point);
      return text({ hovered: args.selector, viewport_point: target });
    },
  );

  register(
    "scroll",
    "Send real mouse-wheel input at target's visible center or optional top-left CSS-pixel offset. Does not recenter target first; works with nested scroll regions and canvas wheel handlers. Positive delta_y scrolls down.",
    {
      selector,
      point: point.optional(),
      delta_x: z.number().int().min(-10_000).max(10_000).default(0),
      delta_y: z.number().int().min(-10_000).max(10_000).default(0),
    },
    async (args, gui) => {
      await gui.scroll(args.selector, args.delta_x, args.delta_y, args.point);
      return text({ scrolled: args.selector, delta_x: args.delta_x, delta_y: args.delta_y });
    },
  );

  register(
    "drag",
    "Left-button drag within a unique visible element using real mouse input. from/to are CSS-pixel offsets from target top-left, not screenshot pixels. Scrolls into view; endpoints must be uncovered and inside viewport. Buttons released even on failure. Non-primary buttons are unsupported by this native driver.",
    {
      selector,
      from: point,
      to: point,
      duration_ms: z.number().int().min(0).max(5000).default(500),
    },
    async (args, gui) => {
      const points = await gui.drag(args.selector, args.from, args.to, args.duration_ms);
      return text({ dragged: args.selector, viewport_points: points });
    },
  );

  register(
    "fill",
    "Replace text in unique visible input or textarea using WebDriver input events. Returns the value observed immediately afterward (passwords redacted, 200 characters); later validation or formatting can still change it.",
    { selector, value: z.string().max(100_000) },
    async (args, gui) => {
      const element = await gui.element(args.selector);
      const browser = gui.browser;
      await gui.dispatch(async () => {
        if (args.value === "") {
          await element.click();
          await browser.keys(["Control", "a"]);
          await browser.keys("Backspace");
        } else await element.setValue(args.value);
      });
      return text({ filled: args.selector, observed: await gui.observe(args.selector) });
    },
  );

  register(
    "select",
    "Select option by value in native HTML select; returns the value observed immediately afterward. For Mantine/custom dropdowns use click on trigger, inspect, then click option.",
    { selector, value: z.string().max(4096) },
    async (args, gui) => {
      const element = await gui.element(args.selector);
      await gui.dispatch(() => element.selectByAttribute("value", args.value));
      return text({ selected: args.selector, observed: await gui.observe(args.selector) });
    },
  );

  register(
    "keys",
    'Send WebDriver keys to focused element; returns route and focus observed afterward. Examples: ["Tab"], ["Escape"], ["Control","s"]. Modifiers released after command.',
    {
      keys: z.array(z.string().min(1).max(100)).min(1).max(16),
    },
    async (args, gui) => {
      const browser = gui.browser;
      await gui.dispatch(() => browser.keys(args.keys));
      return text({ sent: args.keys, observed: await gui.observe() });
    },
  );

  register(
    "wait",
    "Wait for CSS selector state; use a destination element after navigation or step changes. Visible/enabled does not guarantee clickability or that another control is ready. Text condition means text contains supplied string. Hidden succeeds when no matching displayed element remains.",
    {
      selector,
      state: z.enum(["visible", "hidden", "enabled", "text"]).default("visible"),
      text: z.string().max(8000).optional(),
      timeout_ms: z.number().int().min(1).max(60_000).default(15_000),
    },
    async (args, gui) => {
      if (args.state === "text" && args.text === undefined)
        throw new Error("text is required for text state.");
      await gui.browser.execute((css) => {
        document.querySelectorAll(css);
      }, args.selector);
      const waiting = gui.browser.waitUntil(
        async () => {
          const elements = await gui.browser.$$(args.selector).getElements();
          if (args.state === "hidden")
            return (await elements.map((element) => element.isDisplayed())).every(
              (displayed) => !displayed,
            );
          if (elements.length !== 1) return false;
          const element = elements[0];
          if (!(await element.isDisplayed())) return false;
          if (args.state === "enabled") return element.isEnabled();
          // Native E2E tests use textContent too: WebKit can return empty getText() for buttons.
          if (args.state === "text")
            return (
              await gui.browser.execute(
                (css) => document.querySelector(css)?.textContent ?? "",
                args.selector,
              )
            ).includes(args.text!);
          return true;
        },
        {
          timeout: args.timeout_ms,
          timeoutMsg: `Timed out waiting for ${args.selector}: ${args.state}`,
        },
      );
      try {
        await waiting;
      } catch (error) {
        if (args.state === "hidden") throw error;
        const count = await gui.browser
          .execute((css) => document.querySelectorAll(css).length, args.selector)
          .catch(() => 0);
        throw count > 1 ? await gui.ambiguityError(args.selector).catch(() => error) : error;
      }
      return text({ matched: args.selector, state: args.state });
    },
  );

  register(
    "navigate",
    "Navigate a logical hash-router path. Returns requested_route, observed route, and matched (false if the app settled on a different route). Inspect the observed destination after a redirect; wait for a destination control to verify page readiness. Does not bypass project access gates.",
    {
      route: z
        .string()
        .max(4096)
        .regex(/^\/(?!\/)/)
        .describe("App route such as /overview; no URL or hash prefix."),
    },
    async (args, gui) => text(await gui.navigate(args.route)),
  );

  register(
    "copy_project",
    "Copy existing project directory into writable workspace and add copy to isolated Recent Projects. Source untouched; symlinks preserved and external targets read-only. Open copy through Recent Projects; normal profile/access checks apply.",
    {
      source_root: z.string().min(1).max(4096),
    },
    async (args, gui) => {
      const browser = gui.browser;
      const projectFile = await copyProject(args.source_root, gui.workspace!);
      await browser.execute(async (filename) => {
        const debug = (
          window as unknown as {
            __DEBUG__?: {
              stores: {
                globalStore: {
                  addRecentProject(path: string): void;
                  saveSettings(): Promise<void>;
                };
              };
            };
          }
        ).__DEBUG__;
        if (!debug)
          throw new Error(
            "App debug API unavailable; copy exists but could not add Recent Projects entry.",
          );
        debug.stores.globalStore.addRecentProject(filename);
        await debug.stores.globalStore.saveSettings();
      }, projectFile);
      return text({ project_file: projectFile, added_to_recent_projects: true });
    },
  );

  async function shutdown() {
    closing.abort();
    await Promise.allSettled(
      Array.from(sessions.values(), async ({ gui, pending }) => {
        await pending.catch(() => {});
        try {
          await gui.close();
        } catch (error) {
          console.error("Native GUI shutdown failed; disposing isolated test processes:", error);
          await gui.stopDriver();
        }
      }),
    );
  }
  return { server, shutdown };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { server, shutdown } = createServer();
  server.server.onclose = () => {
    void shutdown();
  };
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      void shutdown().then(() => server.close());
    });
  }
  await server.connect(new StdioServerTransport());
}
