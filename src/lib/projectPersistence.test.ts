import { notifications, notificationsStore } from "@mantine/notifications";
import { invoke } from "@tauri-apps/api/core";
import { error as logError } from "@tauri-apps/plugin-log";
import { showErrorNotification } from "./errorNotifications";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projectView } from "../schemas/project";
import { useProjectStore } from "../stores/projectStore";
import { resetProjectStores } from "../stores/projectStoreHydration";
import { projectFixture } from "../test/projectFixtures";
import {
  activateProjectLease,
  invalidateProjectLease,
  resetProjectLifecycleForTests,
} from "./projectLifecycle";
import { projectRequest } from "./projectPersistence";
import { commands } from "./ipc";

vi.mock("./errorNotifications", () => ({ showErrorNotification: vi.fn() }));
vi.unmock("@mantine/notifications");

beforeEach(() => {
  resetProjectLifecycleForTests();
  useProjectStore.setState(useProjectStore.getInitialState(), true);
  useProjectStore.setState({ project: projectView(projectFixture()), loaded: true });
  activateProjectLease("project-1", "/project");
  vi.mocked(invoke).mockReset();
  vi.mocked(logError).mockClear();
  vi.mocked(showErrorNotification).mockClear();
});
afterEach(() => {
  notifications.clean();
  useProjectStore.getState().cancelAutosave();
  resetProjectLifecycleForTests();
  vi.useRealTimers();
});

describe("native project client", () => {
  it("orders pending accepted edits before Save even when accepted cache began clean", async () => {
    const first = { ...projectFixture(), acceptedRevision: 1 };
    first.document.uiState.navbarCollapsed = false;
    const second = {
      ...first,
      acceptedRevision: 2,
      document: {
        ...first.document,
        projectMeta: { ...first.document.projectMeta, currentPhase: "parameters" as const },
      },
    };
    let release!: () => void;
    vi.mocked(invoke)
      .mockImplementationOnce(async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return first;
      })
      .mockResolvedValueOnce(second)
      .mockResolvedValueOnce({ ...second, persistedRevision: 2 });
    const a = useProjectStore.getState().toggleNavbar();
    const save = useProjectStore.getState().saveProject();
    const b = useProjectStore.getState().submitEdit((project) => {
      expect(project.uiState.navbarCollapsed).toBe(false);
      return { kind: "phase", phase: "parameters" };
    });
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(useProjectStore.getState()).toMatchObject({ isDirty: true, pendingEdits: 2 });
    release();
    await Promise.all([a, b, save]);
    expect(vi.mocked(invoke).mock.calls.map(([command]) => command)).toEqual([
      "accept_project_edit",
      "accept_project_edit",
      "save_project",
    ]);
    expect(useProjectStore.getState()).toMatchObject({
      isDirty: false,
      pendingEdits: 0,
      project: { acceptedRevision: 2, persistedRevision: 2 },
    });
    useProjectStore.getState().acceptSnapshot(second);
    expect(useProjectStore.getState()).toMatchObject({
      isDirty: false,
      project: { acceptedRevision: 2, persistedRevision: 2 },
    });
  });

  it("preserves visible unsaved state after native failure and retries latest revision", async () => {
    const persisted = { ...projectFixture(), acceptedRevision: 1, persistedRevision: 1 };
    useProjectStore.setState({
      project: projectView({ ...projectFixture(), acceptedRevision: 1 }),
      isDirty: true,
    });
    vi.mocked(invoke)
      .mockRejectedValueOnce({
        category: "durability_uncertain",
        message: "Directory flush failed",
        details: "Directory flush failed",
      })
      .mockResolvedValueOnce(persisted) // Refresh now sees matching native revisions.
      .mockResolvedValueOnce(persisted) // The edit is accepted as a no-op.
      .mockRejectedValueOnce({ message: "Rename rejected", details: "Correct name" })
      .mockResolvedValueOnce(persisted);
    await expect(useProjectStore.getState().saveProject()).rejects.toMatchObject({
      category: "durability_uncertain",
    });
    expect(useProjectStore.getState()).toMatchObject({
      isDirty: true,
      saveError:
        "Your project was written, but the application could not confirm it is safely stored. Check the drive connection, then try Save again before closing.",
    });
    expect(showErrorNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "project-save:project-1",
        title: "Project not saved",
        message: "Project: Project",
        details: useProjectStore.getState().saveError,
        error: expect.objectContaining({
          category: "durability_uncertain",
          details: "Directory flush failed",
        }),
      }),
    );
    expect(logError).toHaveBeenCalledExactlyOnceWith(
      '[PROJECT] save_project failed: {"category":"durability_uncertain","message":"Directory flush failed","details":"Directory flush failed"}',
    );
    const unsaved = { isDirty: true, saveError: useProjectStore.getState().saveError };
    await useProjectStore.getState().refreshProject();
    expect(useProjectStore.getState()).toMatchObject(unsaved);
    await useProjectStore.getState().renameProject(persisted.document.projectMeta.name);
    expect(useProjectStore.getState()).toMatchObject(unsaved);
    const rejected = useProjectStore.getState().renameProject("Rejected");
    await expect(rejected).rejects.toThrow("Rename rejected");
    useProjectStore.getState().setDraftError("projectName", "Rename rejected");
    useProjectStore.getState().discardRejectedEdit(rejected);
    useProjectStore.getState().setDraftError("projectName", null);
    expect(useProjectStore.getState()).toMatchObject(unsaved);
    await useProjectStore.getState().saveProject();
    expect(useProjectStore.getState()).toMatchObject({ isDirty: false, saveError: null });
  });

  it("keeps a newer rejected edit dirty when an earlier save succeeds, until discarded", async () => {
    const snapshot = projectFixture();
    let finishSave!: (result: typeof snapshot) => void;
    vi.mocked(invoke)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishSave = resolve;
          }),
      )
      .mockRejectedValueOnce({ message: "Edit rejected", details: "Correct edit" });
    const saving = useProjectStore.getState().saveProject();
    await vi.waitFor(() => expect(finishSave).toBeTypeOf("function"));
    const rejected = useProjectStore.getState().toggleNavbar();
    await expect(rejected).rejects.toThrow("Edit rejected");
    finishSave(snapshot);
    await saving;
    expect(useProjectStore.getState()).toMatchObject({ isDirty: true, saveError: "Edit rejected" });
    useProjectStore.getState().discardRejectedEdit(rejected);
    expect(useProjectStore.getState()).toMatchObject({ isDirty: false, saveError: null });
  });

  it.each(["revision 1 snapshot", "revision 2 snapshot", "failure"])(
    "preserves a newer write failure after a late %s",
    async (reply) => {
      const first = { ...projectFixture(), acceptedRevision: 1 };
      const second = { ...first, acceptedRevision: 2 };
      useProjectStore.getState().acceptSnapshot(first);
      let release!: () => void;
      vi.mocked(invoke)
        .mockImplementationOnce(async () => {
          await new Promise<void>((resolve) => {
            release = resolve;
          });
          if (reply === "failure") throw new Error("Revision 1 write failed");
          return reply === "revision 1 snapshot"
            ? { ...first, persistedRevision: 1 }
            : { ...second, persistedRevision: 2 };
        })
        .mockResolvedValueOnce(second)
        .mockRejectedValueOnce(new Error("Revision 2 write failed"))
        .mockResolvedValueOnce({ ...second, persistedRevision: 2 });

      const olderSave = useProjectStore.getState().saveProject();
      await vi.waitFor(() => expect(release).toBeTypeOf("function"));
      await useProjectStore.getState().toggleNavbar();
      await expect(useProjectStore.getState().saveProject()).rejects.toThrow(
        "Revision 2 write failed",
      );
      release();
      if (reply === "failure") await expect(olderSave).rejects.toThrow("Revision 1 write failed");
      else await olderSave;

      expect(useProjectStore.getState()).toMatchObject({
        isDirty: true,
        saveError: "Revision 2 write failed",
        project: {
          acceptedRevision: 2,
          persistedRevision: reply === "revision 2 snapshot" ? 2 : 0,
        },
      });
      expect(showErrorNotification).toHaveBeenCalledTimes(1);
      await useProjectStore.getState().saveProject();
      expect(useProjectStore.getState()).toMatchObject({ isDirty: false, saveError: null });
    },
  );

  it("clears a retried write error while a newer accepted edit remains unsaved", async () => {
    const first = { ...projectFixture(), acceptedRevision: 1 };
    useProjectStore.getState().acceptSnapshot(first);
    let release!: () => void;
    vi.mocked(invoke)
      .mockRejectedValueOnce(new Error("Revision 1 write failed"))
      .mockImplementationOnce(async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return { ...first, persistedRevision: 1 };
      })
      .mockResolvedValueOnce({ ...first, acceptedRevision: 2 });
    await expect(useProjectStore.getState().saveProject()).rejects.toThrow(
      "Revision 1 write failed",
    );
    const retry = useProjectStore.getState().saveProject();
    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    await useProjectStore.getState().toggleNavbar();
    release();
    await retry;
    expect(useProjectStore.getState()).toMatchObject({
      isDirty: true,
      saveError: null,
      project: { acceptedRevision: 2 },
    });
  });

  it("keeps a recovered project dirty until Save repairs the primary", async () => {
    const clean = projectFixture();
    const recovered = { ...clean, recoveredFromBackup: true };
    useProjectStore.getState().acceptSnapshot(recovered);
    expect(useProjectStore.getState().isDirty).toBe(true);
    vi.mocked(invoke).mockResolvedValueOnce(recovered).mockResolvedValueOnce(clean);
    await useProjectStore.getState().renameProject(clean.document.projectMeta.name);
    expect(useProjectStore.getState().isDirty).toBe(true);
    await useProjectStore.getState().saveProject();
    expect(useProjectStore.getState().isDirty).toBe(false);
  });

  it("drops the prior activation's rejected submission when resetting project state", async () => {
    vi.mocked(invoke).mockRejectedValueOnce({ message: "Edit rejected" });
    await expect(useProjectStore.getState().toggleNavbar()).rejects.toThrow("Edit rejected");
    invalidateProjectLease();
    resetProjectStores();
    expect(useProjectStore.getState()).toMatchObject({ isDirty: false, saveError: null });
    await expect(useProjectStore.getState().flushEdits()).resolves.toBeUndefined();
  });

  it("ignores successful old Save completion after reopening the same ID and root", async () => {
    let complete!: () => void;
    vi.mocked(invoke).mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => {
        complete = resolve;
      });
      return projectFixture();
    });
    const oldSave = useProjectStore.getState().saveProject();
    await vi.waitFor(() => expect(complete).toBeTypeOf("function"));
    invalidateProjectLease();
    const reopened = projectView({
      ...projectFixture(),
      activationGeneration: 2,
      acceptedRevision: 1,
    });
    useProjectStore.setState({
      project: reopened,
      isDirty: true,
      saving: true,
      saveError: "New activation error",
    });
    activateProjectLease("project-1", "/project");
    complete();
    await oldSave;
    expect(useProjectStore.getState()).toMatchObject({
      project: reopened,
      isDirty: true,
      saving: true,
      saveError: "New activation error",
    });
  });

  it("uses one project-save notification with safe guidance for repeated framework failures", async () => {
    const diagnostic = new Error("raw native command diagnostic\nstderr: study state");
    vi.mocked(invoke).mockRejectedValue(diagnostic);

    await expect(useProjectStore.getState().saveProject()).rejects.toMatchObject({
      cause: diagnostic,
    });
    await expect(useProjectStore.getState().saveProject()).rejects.toMatchObject({
      cause: diagnostic,
    });

    expect(vi.mocked(showErrorNotification).mock.calls.map(([notice]) => notice.id)).toEqual([
      "project-save:project-1",
      "project-save:project-1",
    ]);
    expect(showErrorNotification).toHaveBeenLastCalledWith({
      id: "project-save:project-1",
      title: "Project not saved",
      message: "Project: Project",
      details:
        "Correct any invalid fields, then try Save again. Keep the project open until saving succeeds.",
      error: expect.objectContaining({ cause: diagnostic }),
    });
    expect(useProjectStore.getState().isDirty).toBe(true);
  });

  it.each([
    [false, true],
    [true, true],
    [false, false],
  ])(
    "shared two-second autosave respects expired activation %s and changed edit %s",
    async (expired, changed) => {
      vi.useFakeTimers();
      vi.mocked(invoke)
        .mockResolvedValueOnce({ ...projectFixture(), acceptedRevision: changed ? 1 : 0 })
        .mockResolvedValueOnce({ ...projectFixture(), acceptedRevision: 1, persistedRevision: 1 });
      await useProjectStore.getState().toggleNavbar();
      if (expired) {
        invalidateProjectLease();
        useProjectStore.setState({
          project: projectView({
            ...projectFixture("other", "Other", "/other"),
            activationGeneration: 2,
          }),
        });
        activateProjectLease("other", "/other");
      }
      await vi.advanceTimersByTimeAsync(1999);
      expect(invoke).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(1);
      expect(invoke).toHaveBeenCalledTimes(expired || !changed ? 1 : 2);
      if (!expired) expect(useProjectStore.getState().isDirty).toBe(false);
    },
  );

  it("blocks Save and close on invalid drafts without clearing accepted A", async () => {
    useProjectStore.getState().setDraftError("parameter", "Correct parameter");
    await expect(useProjectStore.getState().saveProject()).rejects.toThrow("Correct parameter");
    await expect(useProjectStore.getState().closeProject()).rejects.toThrow("Correct parameter");
    expect(invoke).not.toHaveBeenCalled();
    expect(useProjectStore.getState()).toMatchObject({
      project: { projectMeta: { id: "project-1" } },
      draftErrors: { parameter: "Correct parameter" },
      isDirty: true,
    });

    const { id, title, message } = vi.mocked(showErrorNotification).mock.calls[0][0];
    notifications.show({ id, title, message, color: "red", autoClose: false });
    notifications.show({ id: "project-save:other", title, message: "Other", color: "red" });
    useProjectStore.getState().setDraftError("parameter", null);
    vi.mocked(invoke).mockResolvedValueOnce(projectFixture());
    await useProjectStore.getState().saveProject();
    expect(notificationsStore.getState().notifications).toMatchObject([
      { id, title: "Save issue resolved", color: "gray", autoClose: false, message },
      { id: "project-save:other", title, color: "red" },
    ]);
  });

  it("keeps native diagnostics in logs and causes while presenting readable request errors", async () => {
    const invalidArgs =
      'invalid args `edit` for command `accept_project_edit`: invalid type: string "0", expected u32';
    vi.mocked(invoke)
      .mockRejectedValueOnce({
        category: "insufficient_space",
        message: "Disk full",
        details: "Disk full",
      })
      .mockRejectedValueOnce({ category: "unknown" })
      .mockRejectedValueOnce(invalidArgs);
    await expect(
      projectRequest("save_project", () => commands.saveProject(1)),
    ).rejects.toMatchObject({
      category: "insufficient_space",
      message: "Insufficient disk space. Free space on the project volume and try again.",
      details: "Disk full",
      cause: { category: "insufficient_space", message: "Disk full", details: "Disk full" },
    });
    await expect(
      projectRequest("save_project", () => commands.saveProject(1)),
    ).rejects.toMatchObject({
      message:
        "Your project could not be saved. Try Save again. If the problem continues, report it with the application log.",
      cause: { category: "unknown" },
    });
    // Logging failure must not mask the project error or expose its arguments.
    vi.mocked(logError).mockRejectedValueOnce(new Error("Logger unavailable"));
    await expect(
      projectRequest("accept_project_edit", () =>
        commands.acceptProjectEdit(1, { kind: "phase", phase: "parameters" }),
      ),
    ).rejects.toMatchObject({
      message:
        "Your project changes could not be applied. They have not been saved. Try the action again. If the problem continues, report it with the application log.",
      cause: invalidArgs,
    });
    expect(logError).toHaveBeenCalledTimes(3);
    expect(logError).toHaveBeenNthCalledWith(
      1,
      '[PROJECT] save_project failed: {"category":"insufficient_space","message":"Disk full","details":"Disk full"}',
    );
    expect(logError).toHaveBeenNthCalledWith(
      2,
      '[PROJECT] save_project failed: {"category":"unknown"}',
    );
    expect(logError).toHaveBeenLastCalledWith(
      `[PROJECT] accept_project_edit failed: ${invalidArgs}`,
    );
  });
});
