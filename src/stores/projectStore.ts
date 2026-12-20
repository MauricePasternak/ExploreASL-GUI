import { notifications, notificationsStore } from "@mantine/notifications";
import { create } from "zustand";
import { showErrorNotification } from "../lib/errorNotifications";
import type {
  ProjectEdit_Deserialize as ProjectEdit,
  ProjectInspection_Serialize as ProjectInspection,
  ProjectSnapshot_Serialize as ProjectSnapshot,
  BidsReviewGroup_Deserialize as BidsReviewGroup,
  RunEndpoint,
} from "../generated/bindings";
import type { DerivedMetadataGroup } from "../schemas/importSchemas";
import type {
  ProjectFile,
  ProjectPhase,
  ManifestVerdict,
  ManifestFailReason,
} from "../schemas/project";
import { projectView } from "../schemas/project";
import {
  acceptProjectEdit,
  createNativeProject,
  currentProjectSnapshot,
  inspectProject,
  readProjectSnapshot,
  saveNativeProject,
  ProjectStorageError,
  projectStorageErrorMessage,
} from "../lib/projectPersistence";
import {
  commitBidsProjectMutations,
  preflightBidsProjectMutations,
  type SetupPlan,
} from "../lib/bids/setup";
import {
  captureProjectLease,
  isCurrentProjectLease,
  isProjectWorkAccepted,
  registerProjectTask,
} from "../lib/projectLifecycle";
import { closeProjectRuntime, transitionProjectRuntime } from "../lib/projectCoordinator";
import { projectEaslPath } from "../lib/sessionCheckpoint";
import { useGlobalStore } from "./globalStore";
import { pointSelectionContext, useVisualizationStore } from "./visualizationStore";

type EditFactory = (project: ProjectFile) => ProjectEdit;
type VerdictOptions = { reason?: ManifestFailReason; notes?: string; setAt?: number };

interface ProjectState {
  project: ProjectFile | null;
  loaded: boolean;
  isDirty: boolean;
  saving: boolean;
  saveError: string | null;
  writeError: string | null;
  editError: string | null;
  pendingEdits: number;
  draftErrors: Record<string, string>;
  recoveredFromBackup: boolean;
  recovery: (ProjectInspection & { easlPath: string; copied: boolean }) | null;
  acceptSnapshot: (snapshot: ProjectSnapshot) => void;
  submitEdit: (edit: ProjectEdit | EditFactory) => Promise<void>;
  discardRejectedEdit: (edit: Promise<void>) => void;
  setDraftError: (field: string, error: string | null) => void;
  flushEdits: () => Promise<void>;
  cancelAutosave: () => void;
  refreshProject: () => Promise<void>;
  loadProject: (
    path: string,
    options?: { inspection?: ProjectInspection; copied?: boolean },
  ) => Promise<void>;
  attachCurrentProject: (id: string) => Promise<boolean>;
  confirmRecovery: () => Promise<void>;
  declineRecovery: () => void;
  createProject: (
    root: string,
    name: string,
    options: { dataSource: "dicom" | "bids"; planId?: string },
  ) => Promise<void>;
  preflightProjectSetup: (
    root: string,
    name: string,
    source: "dicom" | "bids",
  ) => Promise<SetupPlan>;
  saveProject: (options?: { allowClosedAdmission?: boolean }) => Promise<void>;
  closeProject: () => Promise<void>;
  renameProject: (name: string) => Promise<void>;
  setPhase: (phase: ProjectPhase) => Promise<void>;
  toggleNavbar: () => Promise<void>;
  addReviewer: () => Promise<void>;
  removeReviewer: (id: string) => Promise<void>;
  renameReviewer: (id: string, label: string) => Promise<void>;
  setActiveReviewerId: (id: string) => Promise<void>;
  savePairReview: (
    reviewerId: string,
    review: Extract<ProjectEdit, { kind: "pairReview" }>["review"],
    reaffirm?: boolean,
  ) => Promise<void>;
  removePairReview: (
    reviewerId: string,
    reference: RunEndpoint,
    compared: RunEndpoint,
  ) => Promise<void>;
  setManifestVerdict: (
    subjectSession: string,
    status: "pass" | "fail",
    options?: VerdictOptions,
    reviewerId?: string,
    run?: string,
  ) => Promise<void>;
  removeManifestVerdict: (
    subjectSession: string,
    reviewerId?: string,
    run?: string,
  ) => Promise<void>;
  setResolvedVerdict: (
    subjectSession: string,
    status: "pass" | "fail",
    options?: VerdictOptions,
    run?: string,
  ) => Promise<void>;
  removeResolvedVerdict: (subjectSession: string, run?: string) => Promise<void>;
  confirmBidsReview: (groups: DerivedMetadataGroup[], skippedSubjects: string[]) => Promise<void>;
}

let submissions: Promise<void> = Promise.resolve();
let autosave: ReturnType<typeof setTimeout> | undefined;
let latestSave = 0;
let latestWrite = 0;

function validProfile(): string {
  const global = useGlobalStore.getState();
  if (!global.hasValidProfile())
    throw new Error(
      "Cannot open or create a project without at least one valid execution profile. Fix a profile in Settings.",
    );
  return (
    global.settings.executionProfiles.find(
      (profile) => global.profileValidationState[profile.id]?.valid,
    )?.id ?? ""
  );
}

function failure(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function verdict(status: "pass" | "fail", options: VerdictOptions = {}): ManifestVerdict {
  return { status, ...options, setAt: options.setAt ?? 0 };
}

const initialProjectState = {
  project: null,
  loaded: false,
  isDirty: false,
  saving: false,
  saveError: null,
  writeError: null,
  editError: null,
  pendingEdits: 0,
  draftErrors: {},
  recovery: null,
  recoveredFromBackup: false,
};

export function resetProjectState(): void {
  submissions = Promise.resolve();
  latestSave = 0;
  latestWrite = 0;
  useProjectStore.setState(initialProjectState);
}

function updateProjectStatus(changes: Partial<Omit<ProjectState, "isDirty" | "saveError">>): void {
  useProjectStore.setState((state) => {
    const { project, pendingEdits, draftErrors, writeError, editError } = { ...state, ...changes };
    const saveError = writeError ?? editError;
    return {
      ...changes,
      saveError,
      isDirty:
        pendingEdits > 0 ||
        saveError !== null ||
        Object.keys(draftErrors).length > 0 ||
        Boolean(
          project &&
          (project.recoveredFromBackup || project.acceptedRevision > project.persistedRevision),
        ),
    };
  });
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  ...initialProjectState,
  acceptSnapshot: (snapshot) => {
    const current = get().project;
    if (
      current &&
      (current.activationGeneration !== snapshot.activationGeneration ||
        current.acceptedRevision > snapshot.acceptedRevision ||
        (current.acceptedRevision === snapshot.acceptedRevision &&
          current.persistedRevision > snapshot.persistedRevision))
    )
      return;
    const project = projectView(snapshot);
    const visualization = useVisualizationStore.getState();
    if (
      current &&
      visualization.selectedPointId !== null &&
      pointSelectionContext(current) !== pointSelectionContext(project)
    )
      visualization.selectPoint(null);
    updateProjectStatus({
      project,
      loaded: true,
      recoveredFromBackup: snapshot.recoveredFromBackup,
    });
    if (snapshot.acceptedRevision === snapshot.persistedRevision && !snapshot.recoveredFromBackup)
      useGlobalStore
        .getState()
        .updateRecentProjectName(
          projectEaslPath(snapshot.rootPath),
          snapshot.document.projectMeta.id,
          snapshot.document.projectMeta.name,
        );
  },
  setDraftError: (field, error) => {
    const errors = { ...get().draftErrors };
    if (error) errors[field] = error;
    else delete errors[field];
    updateProjectStatus({ draftErrors: errors });
  },
  cancelAutosave: () => {
    clearTimeout(autosave);
    autosave = undefined;
  },
  submitEdit: (edit) => {
    const lease = captureProjectLease();
    const project = get().project;
    if (!lease || !project || !isProjectWorkAccepted())
      return Promise.reject(new Error("Project transition is in progress; edit was not admitted."));
    const previous = submissions;
    const operation = registerProjectTask(async () => {
      await previous.catch(() => undefined);
      if (!isCurrentProjectLease(lease)) return;
      let editError = null;
      try {
        const before = get().project!;
        const accepted = await acceptProjectEdit(
          project.activationGeneration,
          typeof edit === "function" ? edit(before) : edit,
        );
        if (!isCurrentProjectLease(lease)) return;
        get().acceptSnapshot(accepted);
        if (
          accepted.acceptedRevision > before.acceptedRevision &&
          accepted.acceptedRevision > accepted.persistedRevision
        ) {
          get().cancelAutosave();
          autosave = setTimeout(() => {
            if (isCurrentProjectLease(lease) && isProjectWorkAccepted())
              void get()
                .saveProject()
                .catch(() => undefined);
          }, 2000);
        }
      } catch (error) {
        if (isCurrentProjectLease(lease)) {
          editError = failure(error);
          throw error;
        }
      } finally {
        if (isCurrentProjectLease(lease))
          updateProjectStatus({ pendingEdits: get().pendingEdits - 1, editError });
      }
    });
    submissions = operation;
    updateProjectStatus({ pendingEdits: get().pendingEdits + 1 });
    return operation;
  },
  discardRejectedEdit: (edit) => {
    // Cancelling a rejected form must not acknowledge a newer edit's failure.
    if (submissions !== edit || get().pendingEdits > 0) return;
    submissions = Promise.resolve();
    updateProjectStatus({ editError: null });
  },
  flushEdits: async () => {
    let pending: Promise<void>;
    do {
      pending = submissions;
      await pending;
    } while (pending !== submissions);
    const state = get();
    if (Object.keys(state.draftErrors).length) throw new Error(Object.values(state.draftErrors)[0]);
  },
  saveProject: async (options) => {
    const lease = captureProjectLease();
    const meta = get().project?.projectMeta;
    if (!meta) return;
    if (lease && !isProjectWorkAccepted() && !options?.allowClosedAdmission)
      throw new Error("Project transition is in progress; save was not admitted.");
    get().cancelAutosave();
    const attempt = ++latestSave;
    const notificationId = `project-save:${meta.id}`;
    set({ saving: true });
    let writeStarted = false;
    try {
      await get().flushEdits();
      const project = get().project;
      if (!project || !lease || !isCurrentProjectLease(lease)) return;
      // A save blocked by drafts never supersedes an in-flight native write.
      latestWrite = attempt;
      writeStarted = true;
      const saved = await saveNativeProject(project.activationGeneration);
      if (isCurrentProjectLease(lease)) {
        get().acceptSnapshot(saved);
        if (attempt === latestWrite) updateProjectStatus({ writeError: null });
        if (attempt === latestSave && !get().isDirty) {
          // Keep the original details available until dismissal, including for queued errors.
          notifications.updateState(notificationsStore, (items) =>
            items.map((item) =>
              item.id === notificationId
                ? { ...item, title: "Save issue resolved", color: "gray", priority: 0 }
                : item,
            ),
          );
        }
      }
    } catch (error) {
      const latestAttempt = writeStarted ? latestWrite : latestSave;
      if (lease && isCurrentProjectLease(lease) && attempt === latestAttempt) {
        // Draft failures stay field-owned and must not replace an actual save failure.
        if (writeStarted) updateProjectStatus({ writeError: failure(error) });
        showErrorNotification({
          id: notificationId,
          title: "Project not saved",
          message: `Project: ${get().project?.projectMeta.name ?? meta.name}`,
          details:
            error instanceof ProjectStorageError
              ? projectStorageErrorMessage(error)
              : "Correct any invalid fields, then try Save again. Keep the project open until saving succeeds.",
          error,
        });
      }
      throw error;
    } finally {
      if (isCurrentProjectLease(lease) && attempt === latestSave) set({ saving: false });
    }
  },
  refreshProject: async () => {
    const lease = captureProjectLease();
    const project = get().project;
    if (!project) return;
    const snapshot = await readProjectSnapshot(project.activationGeneration);
    if (isCurrentProjectLease(lease)) get().acceptSnapshot(snapshot);
  },
  loadProject: async (path, options) => {
    validProfile();
    const inspection =
      options?.inspection ??
      (await inspectProject(path, useGlobalStore.getState().settings.recentProjects));
    if (inspection.recoveredFromBackup) {
      set({ recovery: { ...inspection, easlPath: path, copied: options?.copied ?? false } });
      return;
    }
    await transitionProjectRuntime(inspection, { copied: options?.copied ?? false });
  },
  attachCurrentProject: async (id) => {
    validProfile();
    const snapshot = await currentProjectSnapshot();
    if (!snapshot || snapshot.document.projectMeta.id !== id) return false;
    await transitionProjectRuntime(snapshot);
    return true;
  },
  confirmRecovery: async () => {
    const recovery = get().recovery;
    if (recovery)
      await transitionProjectRuntime(recovery, { confirmBackup: true, copied: recovery.copied });
  },
  declineRecovery: () => set({ recovery: null }),
  preflightProjectSetup: (root, name, source) =>
    preflightBidsProjectMutations(root, source, name, validProfile()),
  createProject: async (root, name, options) => {
    const profile = validProfile();
    if (!options?.dataSource) throw new Error("createProject requires options.dataSource");
    if (options.planId) {
      const result = await commitBidsProjectMutations(options.planId);
      if (!result.candidateId || !result.projectDocument || !result.projectPath)
        throw new Error("Setup repair cannot create a project.");
      await transitionProjectRuntime({
        candidateId: result.candidateId,
        projectId: result.projectDocument.projectMeta.id,
        name: result.projectDocument.projectMeta.name,
        rootPath: root,
        recoveredFromBackup: false,
        duplicatePath: null,
        movedFrom: null,
        setupRecovered: 0,
      });
    } else
      await transitionProjectRuntime(
        await createNativeProject(root, name, options.dataSource, profile),
      );
  },
  closeProject: () => closeProjectRuntime(),
  renameProject: (name) => get().submitEdit({ kind: "renameProject", name }),
  setPhase: (phase) => get().submitEdit({ kind: "phase", phase }),
  toggleNavbar: () =>
    get().submitEdit((project) => ({
      kind: "navbar",
      collapsed: !(project.uiState.navbarCollapsed ?? true),
    })),
  addReviewer: () => get().submitEdit({ kind: "addReviewer" }),
  removeReviewer: (id) => get().submitEdit({ kind: "removeReviewer", id }),
  renameReviewer: (id, label) => get().submitEdit({ kind: "renameReviewer", id, label }),
  setActiveReviewerId: (id) => get().submitEdit({ kind: "activeReviewer", id }),
  savePairReview: (reviewerId, review, reaffirm = false) =>
    get().submitEdit({ kind: "pairReview", reviewerId, review, reaffirm }),
  removePairReview: (reviewerId, reference, compared) =>
    get().submitEdit({ kind: "removePairReview", reviewerId, reference, compared }),
  setManifestVerdict: (subjectSession, status, options, reviewerId, run) =>
    get().submitEdit({
      kind: "verdict",
      subjectSession,
      reviewerId: reviewerId ?? null,
      ...(run === undefined ? {} : { run }),
      value: verdict(status, options),
    }),
  removeManifestVerdict: (subjectSession, reviewerId, run) =>
    get().submitEdit({
      kind: "verdict",
      subjectSession,
      reviewerId: reviewerId ?? null,
      ...(run === undefined ? {} : { run }),
      value: null,
    }),
  setResolvedVerdict: (subjectSession, status, options, run) =>
    get().submitEdit({
      kind: "resolution",
      subjectSession,
      ...(run === undefined ? {} : { run }),
      value: verdict(status, options),
    }),
  removeResolvedVerdict: (subjectSession, run) =>
    get().submitEdit({
      kind: "resolution",
      subjectSession,
      ...(run === undefined ? {} : { run }),
      value: null,
    }),
  confirmBidsReview: (groups, skippedSubjects) =>
    // Draft metadata may contain null/unknown JSON; native acceptance validates it.
    get().submitEdit(() => {
      if (Object.keys(get().draftErrors).length)
        throw new Error(Object.values(get().draftErrors)[0]);
      return {
        kind: "confirmBids",
        groups: groups as unknown as BidsReviewGroup[],
        skipped: skippedSubjects,
      };
    }),
}));
