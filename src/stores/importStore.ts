import { z } from "zod";
import { create } from "zustand";

import { commands, unwrap } from "../lib/ipc";

import { formatBidsScanValidationError } from "../lib/bids/errorFormatter";
import { logAction } from "../lib/debug";
import { inspectSourcePath } from "../lib/projectPaths";
import { type ImportSubjectStatus } from "../lib/importStatus";
import {
  captureProjectLease,
  isCurrentProjectLease,
  isProjectWorkAccepted,
  registerProjectTask,
  type ProjectLease,
} from "../lib/projectLifecycle";
import { portableKey, type StagingValidationIssue } from "../lib/stagingValidation";
import { useGlobalStore } from "./globalStore";
import { useProjectStore } from "./projectStore";
import { isActiveProcessingPhase, useProcessingStore } from "./processingStore";
import type { ProjectFile } from "../schemas/project";
import type {
  MappingState_Serialize as MappingState,
  BidsValidationReport_Serialize,
} from "../generated/bindings";

import type {
  DerivedMetadataGroup,
  ImportLifecycle,
  ImportProgress,
  ImportRunSnapshot,
  MetadataGroup,
  ModalityAlias,
  PathPattern,
  SessionAlias,
  SubjectRename,
  SubjectRow,
  TokenAssignment,
  TokenTag,
} from "../schemas/importSchemas";
import { DerivedMetadataGroupSchema } from "../schemas/importSchemas";

/** Display defaults only. Accepted settings live in the project cache. */
export const EMPTY_IMPORT_SETTINGS: Required<MappingState> = {
  sourceDataPath: "",
  rawPaths: [],
  pathPatterns: [],
  bMatchDirectories: true,
  ingestionComplete: false,
  tokenizerConfigs: {},
  modalityAliases: [],
  sessionAliases: [],
  runAliases: [],
  subjectRenames: [],
  metadataGroups: [],
  subjectRows: [],
};
export function importSettings(project: ProjectFile | null) {
  return { ...EMPTY_IMPORT_SETTINGS, ...project?.mappingState };
}
export const acceptedImportSettings = () => importSettings(useProjectStore.getState().project);

type AliasDrafts = Partial<
  Pick<Required<MappingState>, "subjectRenames" | "sessionAliases" | "runAliases">
>;

function renamedSubjectRows(state: Required<MappingState>, renames: SubjectRename[]) {
  const targets = new Map(renames.map((rename) => [rename.original, rename.target]));
  const byOriginal = new Map(state.subjectRenames.map((rename) => [rename.original, rename]));
  const byTarget = new Map<string, SubjectRename[]>();
  for (const rename of state.subjectRenames) {
    const matches = byTarget.get(rename.target) ?? [];
    matches.push(rename);
    byTarget.set(rename.target, matches);
  }
  return state.subjectRows.map((row) => {
    // Captured identity stays stable even while two draft targets collide.
    const captured = row.id.startsWith("captured:")
      ? byOriginal.get(row.id.slice("captured:".length, -row.session.length - 1))
      : undefined;
    const matches =
      captured?.target === row.subject ? [captured] : (byTarget.get(row.subject) ?? []);
    if (matches.length > 1)
      throw new Error(
        "Existing subject assignments are ambiguous. Restore a known-good mapping before renaming.",
      );
    const original = matches[0]?.original ?? row.subject;
    return {
      ...row,
      id: `captured:${original}/${row.session}`,
      subject: targets.get(original) ?? row.subject,
    };
  });
}

function editAliasList<K extends keyof AliasDrafts>(field: K, values: Required<AliasDrafts>[K]) {
  const lease = captureProjectLease();
  if (!lease || !isProjectWorkAccepted()) return;
  useImportStore.setState((state) => ({ aliasDrafts: { ...state.aliasDrafts, [field]: values } }));
  const errorKey = `import.${field}`;
  useProjectStore.getState().setDraftError(errorKey, null);
  void editMapping((state) => ({
    [field]: values,
    ...(field === "subjectRenames" &&
      state.subjectRows.length > 0 && {
        subjectRows: renamedSubjectRows(state, values as SubjectRename[]),
      }),
  })).then(
    () => {
      if (!isCurrentProjectLease(lease) || useImportStore.getState().aliasDrafts[field] !== values)
        return;
      const drafts = { ...useImportStore.getState().aliasDrafts };
      delete drafts[field];
      useImportStore.setState({ aliasDrafts: drafts });
      useProjectStore.getState().setDraftError(errorKey, null);
    },
    (error: unknown) => {
      if (isCurrentProjectLease(lease) && useImportStore.getState().aliasDrafts[field] === values)
        useProjectStore
          .getState()
          .setDraftError(errorKey, error instanceof Error ? error.message : String(error));
    },
  );
}

function editMapping(
  update: Partial<MappingState> | ((mapping: Required<MappingState>) => Partial<MappingState>),
) {
  const operation = useProjectStore.getState().submitEdit((project) => ({
    kind: "import",
    mapping: {
      ...project.mappingState,
      ...(typeof update === "function" ? update(importSettings(project)) : update),
    },
    preferences: {
      activeStep: project.uiState.import?.activeStep,
      selectedProfileId: project.uiState.import?.selectedProfileId,
    },
  }));
  // Existing immediate editors remain fire-and-forget; awaited editors receive rejection.
  void operation.catch(() => undefined);
  return operation;
}

// =============================================================================
// State Interface
// =============================================================================

export type ImportPhase = ImportLifecycle;

export type StagingPreflightStatus = "idle" | "pending" | "valid" | "invalid" | "failed";

/** Runtime-only native staging validation. Never serialized into project.easl. */
export interface StagingPreflightState {
  status: StagingPreflightStatus;
  fingerprint: string | null;
  requestId: number;
  lease: ProjectLease | null;
  issues: StagingValidationIssue[];
  error: string | null;
}

/** Session-only BIDS review scan state. Not persisted to .easl. */
export interface BidsReviewState {
  scanComplete: boolean;
  scanError: string | null;
  detectedGroups: DerivedMetadataGroup[];
  /**
   * Subjects skipped by the BIDS scanner (e.g. missing ASL sidecars).
   * Format convention: `"sub-XX_<session>"` per design D2/D11/D20.
   */
  skippedSubjects: string[];
}

export type DicomSourceAvailability =
  | { status: "unconfigured" | "available"; savedPath: string | null; message: null }
  | { status: "missing" | "unreadable" | "ambiguous"; savedPath: string; message: string };

export interface BidsValidationState {
  status: "idle" | "running" | "complete" | "error";
  report: BidsValidationReport_Serialize | null;
  error: { message: string; details: string } | null;
  requestId: symbol | null;
  lastAutomaticRun: string | null;
}

/** Presentation of existing runtime admission; native checks remain authoritative. */
export function bidsValidationDisabledReason(): string | null {
  const importState = useImportStore.getState();
  const processing = useProcessingStore.getState();
  if (!isProjectWorkAccepted()) return "Project transition is in progress.";
  if (importState.confirmationRequired)
    return "Import requires confirmation that external work has stopped before validation.";
  if (["preparing", "running", "finalizing", "cancelling"].includes(importState.importPhase))
    return "Import is modifying the dataset. Wait for it to settle before validation.";
  if (processing.availableAction === "confirmStopped")
    return "Processing requires confirmation that external work has stopped before validation.";
  if (isActiveProcessingPhase(processing.processingPhase))
    return "Processing is modifying the dataset. Wait for it to settle before validation.";
  return null;
}

export interface ImportState {
  /** Unaccepted editor text only; never used to compile or save configuration. */
  aliasDrafts: AliasDrafts;
  // Step 5: Import execution
  importPhase: ImportPhase;
  importCompleted: boolean;
  importLog: string[];
  importProgress: Record<string, ImportProgress>;
  importRunning: boolean;
  importSummary: {
    succeeded: number;
    failed: number;
    errors: string[];
  } | null;
  /** Session-only native attachment. Never persisted to project.easl. */
  activeRunId: string | null;
  ownershipGeneration: number | null;
  /** Session-only ordering guard for delayed command responses/events. */
  nativeSnapshotUpdatedAtMs: number | null;
  confirmationRequired: boolean;
  terminalRunId: string | null;
  /** Session-only ownership guard for an in-flight native stop confirmation. */
  confirmingStoppedRunId: string | null;
  confirmingStoppedGeneration: number | null;
  importRunError: string | null;

  // BIDS review (session-only, not persisted)
  bidsReview: BidsReviewState;
  bidsValidation: BidsValidationState;
  runBidsValidation: (automaticRun?: string) => Promise<void>;
  sourceAvailability: DicomSourceAvailability;
  stagingPreflight: StagingPreflightState;

  /** Inline pre-run error (e.g. missing/invalid profile). Not persisted. */
  profileError: string | null;
  setSelectedProfileId: (id: string | null) => void;
  autoSelectProfile: () => void;
  clearProfileError: () => void;

  // Actions
  setActiveStep: (step: number) => void;
  setSourceDataPath: (path: string, lease?: ProjectLease | null) => Promise<void>;
  relinkCompatibleSource: (path: string, lease?: ProjectLease | null) => Promise<void>;
  relinkIncompatibleSource: (
    path: string,
    paths: string[],
    patterns: PathPattern[],
    lease?: ProjectLease | null,
  ) => Promise<void>;
  inspectSourceAvailability: () => Promise<void>;
  beginStagingPreflight: (fingerprint: string, lease: ProjectLease | null) => number;
  resolveStagingPreflight: (
    requestId: number,
    fingerprint: string,
    lease: ProjectLease | null,
    result: { valid: boolean; issues: StagingValidationIssue[] },
  ) => void;
  failStagingPreflight: (
    requestId: number,
    fingerprint: string,
    lease: ProjectLease | null,
    error: string,
  ) => void;
  resetStagingPreflight: () => void;
  setIngestionResults: (
    paths: string[],
    patterns: PathPattern[],
    lease?: ProjectLease | null,
  ) => Promise<void>;
  setBMatchDirectories: (value: boolean) => void;
  setTokenAssignment: (
    patternSignature: string,
    blockIndex: number,
    subBlockIndex: number | null,
    tag: TokenTag,
  ) => void;
  removeTokenAssignment: (
    patternSignature: string,
    blockIndex: number,
    subBlockIndex: number | null,
  ) => void;
  setTokenizerConfig: (patternSignature: string, assignments: TokenAssignment[]) => void;
  setModalityAliases: (aliases: ModalityAlias[]) => void;
  updateModalityAlias: (captured: string, mapped: ModalityAlias["mapped"]) => void;
  setSessionAliases: (aliases: SessionAlias[]) => void;
  setRunAliases: (aliases: SessionAlias[]) => void;
  setSubjectRenames: (renames: SubjectRename[]) => void;
  updateSubjectRename: (original: string, target: string) => void;
  addMetadataGroup: (group: MetadataGroup, rowIds?: string[]) => Promise<void>;
  removeMetadataGroup: (id: string) => void;
  updateMetadataGroup: (id: string, updates: Partial<MetadataGroup>) => Promise<void>;
  setSubjectRows: (rows: SubjectRow[]) => void;
  startImport: (subjects?: string[]) => void;
  addLogLines: (lines: string[]) => void;
  markSubjectRunning: (subject: string, step?: "DCM2NII" | "NII2BIDS") => void;
  bindImportRunSnapshot: (snapshot: ImportRunSnapshot) => void;
  reconcileImportRunSnapshot: (snapshot: ImportRunSnapshot, lease?: ProjectLease | null) => void;
  markSubjectDiagnosticFailure: (subject: string, message: string) => void;
  reconstructProgressFromLockFiles: (
    statuses: ImportSubjectStatus[],
    subjects: string[],
    staleness: Record<string, boolean>,
  ) => void;
  resetImport: () => void;
  // BIDS review actions
  startBidsScan: (rootPath: string) => Promise<void>;
  setDetectedGroups: (groups: DerivedMetadataGroup[]) => void;
  retryBidsScan: (rootPath: string) => Promise<void>;
  rescanConfirmedBidsProject: (rootPath: string) => Promise<void>;
  backToLanding: () => void;
  resetBidsReview: () => void;
}

// =============================================================================
// Initial State
// =============================================================================

const INITIAL_STATE = {
  bidsValidation: {
    status: "idle",
    report: null,
    error: null,
    requestId: null,
    lastAutomaticRun: null,
  } as BidsValidationState,
  aliasDrafts: {} as AliasDrafts,
  importPhase: "idle" as ImportPhase,
  importCompleted: false,
  importLog: [] as string[],
  importProgress: {} as Record<string, ImportProgress>,
  importRunning: false,
  importSummary: null as ImportState["importSummary"],
  activeRunId: null as string | null,
  ownershipGeneration: null as number | null,
  nativeSnapshotUpdatedAtMs: null as number | null,
  confirmationRequired: false,
  terminalRunId: null as string | null,
  confirmingStoppedRunId: null as string | null,
  confirmingStoppedGeneration: null as number | null,
  importRunError: null as string | null,
  bidsReview: {
    scanComplete: false,
    scanError: null,
    detectedGroups: [] as DerivedMetadataGroup[],
    skippedSubjects: [] as string[],
  },
  profileError: null as string | null,
  sourceAvailability: {
    status: "unconfigured",
    savedPath: null,
    message: null,
  } as DicomSourceAvailability,
  stagingPreflight: {
    status: "idle" as StagingPreflightStatus,
    fingerprint: null,
    requestId: 0,
    lease: null,
    issues: [] as StagingValidationIssue[],
    error: null,
  },
};

const NATIVE_PHASE_ORDER: Record<ImportPhase, number> = {
  idle: 0,
  preparing: 1,
  running: 2,
  finalizing: 3,
  cancelling: 3,
  completed: 4,
  failed: 4,
  cancelled: 4,
  interrupted: 4,
};

function snapshotRegressesLifecycle(current: ImportPhase, incoming: ImportPhase): boolean {
  // Cancelling -> Running is the one intentional rollback: native cancellation
  // failure restores actionable process ownership. Every other lower phase is
  // an obsolete response/event, including equal-millisecond readiness races.
  if (current === "cancelling" && incoming === "running") return false;
  return NATIVE_PHASE_ORDER[incoming] < NATIVE_PHASE_ORDER[current];
}

function createInitialImportState() {
  return {
    ...INITIAL_STATE,
    importLog: [],
    failedSubjects: [],
    importProgress: {},
    bidsReview: {
      scanComplete: false,
      scanError: null,
      detectedGroups: [],
      skippedSubjects: [],
    },
  };
}

function subjectProgress(subject: string, existing?: ImportProgress): ImportProgress {
  return (
    existing ?? {
      subject,
      session: "",
      status: "pending",
    }
  );
}

async function scanBidsSidecars(rootPath: string) {
  let groupsWithId: Array<
    Record<string, unknown> & { fingerprintHash?: string; id?: string; label?: string }
  > = [];

  try {
    const result = await unwrap(commands.scanBidsSidecars(rootPath));

    // Map fingerprintHash to id to match schema expectations.
    groupsWithId = result.groups.map((g) => ({
      ...g,
      id: g.fingerprintHash,
    }));

    const detectedGroups = DerivedMetadataGroupSchema.array().parse(groupsWithId);
    return {
      detectedGroups,
      skippedSubjects: result.skipped,
    };
  } catch (err) {
    let message = err instanceof Error ? err.message : String(err);
    if (err instanceof z.ZodError) {
      message = formatBidsScanValidationError(err, groupsWithId);
    }
    // @ts-expect-error - Error cause option is not defined in ES2020 target library
    throw new Error(message, { cause: err });
  }
}

// =============================================================================
// Store
// =============================================================================

let latestBidsScan: symbol | undefined;
let validationTask: { lease: ProjectLease; requestId: symbol; promise: Promise<void> } | null =
  null;

export const useImportStore = create<ImportState>((set, get) => ({
  ...INITIAL_STATE,

  runBidsValidation: (automaticRun) => {
    const lease = captureProjectLease();
    const project = useProjectStore.getState().project;
    if (
      !lease ||
      !project ||
      !isCurrentProjectLease(lease) ||
      project.projectMeta.id !== lease.projectId ||
      project.projectMeta.rootPath !== lease.rootPath ||
      bidsValidationDisabledReason()
    )
      return Promise.resolve();
    const source = project.projectMeta.dataSource;
    const generation = project.activationGeneration;
    const automaticKey = automaticRun ? `${lease.generation}:${automaticRun}` : null;
    if (automaticKey && get().bidsValidation.lastAutomaticRun === automaticKey)
      return Promise.resolve();
    if (
      validationTask &&
      isCurrentProjectLease(validationTask.lease) &&
      get().bidsValidation.requestId === validationTask.requestId
    ) {
      if (automaticKey)
        set({ bidsValidation: { ...get().bidsValidation, lastAutomaticRun: automaticKey } });
      return validationTask.promise;
    }
    const requestId = Symbol();
    const current = () => {
      const active = useProjectStore.getState().project;
      return (
        isCurrentProjectLease(lease) &&
        get().bidsValidation.requestId === requestId &&
        active?.activationGeneration === generation &&
        active.projectMeta.dataSource === source
      );
    };
    set({
      bidsValidation: {
        status: "running",
        report: null,
        error: null,
        requestId,
        lastAutomaticRun: automaticKey ?? get().bidsValidation.lastAutomaticRun,
      },
    });
    const promise = registerProjectTask(async () => {
      try {
        if (!current()) return;
        const response = await commands.validateBidsDataset(generation);
        if (!current()) return;
        set({
          bidsValidation: {
            ...get().bidsValidation,
            status: response.status === "ok" ? "complete" : "error",
            report: response.status === "ok" ? response.data : null,
            error: response.status === "error" ? response.error : null,
          },
        });
      } catch {
        if (current())
          set({
            bidsValidation: {
              ...get().bidsValidation,
              status: "error",
              report: null,
              error: { message: "Validation could not complete", details: "" },
            },
          });
      }
    });
    validationTask = { lease, requestId, promise };
    void promise.then(() => {
      if (validationTask?.requestId === requestId) validationTask = null;
    });
    return promise;
  },

  setActiveStep: (step) => {
    void useProjectStore
      .getState()
      .submitEdit((project) => ({
        kind: "import",
        mapping: project.mappingState,
        preferences: {
          activeStep: step,
          selectedProfileId: project.uiState.import?.selectedProfileId,
        },
      }))
      .catch(() => undefined);
  },

  setSourceDataPath: async (path, lease = captureProjectLease()) => {
    if (!isCurrentProjectLease(lease) || !isProjectWorkAccepted()) return;
    await useProjectStore.getState().submitEdit((project) => ({
      kind: "import",
      mapping: { ...project.mappingState, sourceDataPath: path },
      preferences: {
        activeStep: project.uiState.import?.activeStep,
        selectedProfileId: project.uiState.import?.selectedProfileId,
      },
    }));
    if (!isCurrentProjectLease(lease)) return;
    const accepted = acceptedImportSettings().sourceDataPath;
    set({ sourceAvailability: { status: "available", savedPath: accepted, message: null } });
  },

  relinkCompatibleSource: async (path, lease = captureProjectLease()) => {
    if (!isCurrentProjectLease(lease) || !isProjectWorkAccepted()) return;
    await useProjectStore
      .getState()
      .submitEdit({ kind: "relinkDicom", path, rawPaths: [], patterns: [], compatible: true });
    if (isCurrentProjectLease(lease))
      set({
        sourceAvailability: {
          status: "available",
          savedPath: acceptedImportSettings().sourceDataPath,
          message: null,
        },
      });
  },

  relinkIncompatibleSource: async (path, paths, patterns, lease = captureProjectLease()) => {
    if (!isCurrentProjectLease(lease) || !isProjectWorkAccepted()) return;
    await useProjectStore
      .getState()
      .submitEdit({ kind: "relinkDicom", path, rawPaths: paths, patterns, compatible: false });
    if (!isCurrentProjectLease(lease)) return;
    set({
      importProgress: {},
      importPhase: "idle",
      importCompleted: false,
      importLog: [],
      importRunning: false,
      importSummary: null,
      sourceAvailability: {
        status: "available",
        savedPath: acceptedImportSettings().sourceDataPath,
        message: null,
      },
    });
  },

  inspectSourceAvailability: async () => {
    const project = useProjectStore.getState().project;
    const path = project?.mappingState.sourceDataPath;
    const lease = captureProjectLease();
    if (!project || project.projectMeta.dataSource !== "dicom" || !path) return;
    set({
      sourceAvailability: {
        status: "unreadable",
        savedPath: path,
        message: "Checking saved DICOM source.",
      },
    });
    try {
      const inspected = await inspectSourcePath(project.projectMeta.rootPath, path);
      if (!isCurrentProjectLease(lease)) return;
      set({
        sourceAvailability:
          inspected.exists && inspected.readable && inspected.isDirectory
            ? { status: "available", savedPath: path, message: null }
            : {
                status: inspected.exists ? "unreadable" : "missing",
                savedPath: path,
                message:
                  "Saved DICOM source is unavailable. Relink it before scanning or importing.",
              },
      });
    } catch (error) {
      if (isCurrentProjectLease(lease))
        set({
          sourceAvailability: {
            status: "unreadable",
            savedPath: path,
            message: `Cannot inspect saved DICOM source. Relink it before scanning or importing. ${error instanceof Error ? error.message : String(error)}`,
          },
        });
    }
  },

  beginStagingPreflight: (fingerprint, lease) => {
    const requestId = get().stagingPreflight.requestId + 1;
    set({
      stagingPreflight: {
        status: "pending",
        fingerprint,
        requestId,
        lease,
        issues: [],
        error: null,
      },
    });
    return requestId;
  },

  resolveStagingPreflight: (requestId, fingerprint, lease, result) => {
    const current = get().stagingPreflight;
    if (
      current.requestId !== requestId ||
      current.fingerprint !== fingerprint ||
      current.lease !== lease ||
      !isCurrentProjectLease(lease) ||
      !isProjectWorkAccepted()
    ) {
      return;
    }
    set({
      stagingPreflight: {
        ...current,
        status: result.valid ? "valid" : "invalid",
        issues: result.issues,
        error: null,
      },
    });
  },

  failStagingPreflight: (requestId, fingerprint, lease, error) => {
    const current = get().stagingPreflight;
    if (
      current.requestId !== requestId ||
      current.fingerprint !== fingerprint ||
      current.lease !== lease ||
      !isCurrentProjectLease(lease) ||
      !isProjectWorkAccepted()
    ) {
      return;
    }
    set({ stagingPreflight: { ...current, status: "failed", error } });
  },

  resetStagingPreflight: () => {
    const current = get().stagingPreflight;
    set({
      stagingPreflight: {
        status: "idle",
        fingerprint: null,
        requestId: current.requestId + 1,
        lease: null,
        issues: [],
        error: null,
      },
    });
  },

  setIngestionResults: async (paths, patterns, lease = captureProjectLease()) => {
    if (!isCurrentProjectLease(lease) || !isProjectWorkAccepted()) return;
    return editMapping({
      rawPaths: paths,
      pathPatterns: patterns,
      ingestionComplete: paths.length > 0,
    });
  },

  setBMatchDirectories: (value) => {
    editMapping({ bMatchDirectories: value });
  },

  setTokenAssignment: (patternSignature, blockIndex, subBlockIndex, tag) => {
    editMapping((state) => {
      const existing = state.tokenizerConfigs[patternSignature] ?? [];

      // Remove any existing assignment at this exact position
      const filtered = existing.filter(
        (a) => !(a.blockIndex === blockIndex && a.subBlockIndex === subBlockIndex),
      );

      // Add the new assignment
      const updated = [...filtered, { blockIndex, subBlockIndex, tag }];

      return {
        tokenizerConfigs: {
          ...state.tokenizerConfigs,
          [patternSignature]: updated,
        },
      };
    });
  },

  removeTokenAssignment: (patternSignature, blockIndex, subBlockIndex) => {
    editMapping((state) => {
      const existing = state.tokenizerConfigs[patternSignature] ?? [];
      const filtered = existing.filter(
        (a) => !(a.blockIndex === blockIndex && a.subBlockIndex === subBlockIndex),
      );

      return {
        tokenizerConfigs: {
          ...state.tokenizerConfigs,
          [patternSignature]: filtered,
        },
      };
    });
  },

  setTokenizerConfig: (patternSignature, assignments) => {
    editMapping((state) => ({
      tokenizerConfigs: {
        ...state.tokenizerConfigs,
        [patternSignature]: assignments,
      },
    }));
  },

  setModalityAliases: (aliases) => {
    editMapping({ modalityAliases: aliases });
  },

  updateModalityAlias: (captured, mapped) => {
    editMapping((state) => ({
      modalityAliases: state.modalityAliases.map((a) =>
        a.captured === captured ? { ...a, mapped } : a,
      ),
    }));
  },

  setSessionAliases: (aliases) => {
    editAliasList("sessionAliases", aliases);
  },

  setRunAliases: (aliases) => {
    editAliasList("runAliases", aliases);
  },

  setSubjectRenames: (renames) => {
    editAliasList("subjectRenames", renames);
  },

  updateSubjectRename: (original, target) => {
    get().setSubjectRenames(
      (get().aliasDrafts.subjectRenames ?? acceptedImportSettings().subjectRenames).map((r) =>
        r.original === original ? { ...r, target } : r,
      ),
    );
  },

  addMetadataGroup: (group, rowIds = []) => {
    return editMapping((state) => {
      if (state.metadataGroups.some((g) => g.id === group.id)) {
        return {};
      }
      return {
        metadataGroups: [...state.metadataGroups, group],
        ...(rowIds.length > 0 && {
          subjectRows: state.subjectRows.map((row) =>
            rowIds.includes(row.id) ? { ...row, groupId: group.id } : row,
          ),
        }),
      };
    });
  },

  removeMetadataGroup: (id) => {
    editMapping((state) => ({
      metadataGroups: state.metadataGroups.filter((g) => g.id !== id),
      subjectRows: state.subjectRows.map((row) =>
        row.groupId === id ? { ...row, groupId: "global-defaults" } : row,
      ),
    }));
  },

  updateMetadataGroup: (id, updates) => {
    return editMapping((state) => ({
      metadataGroups: state.metadataGroups.map((g) => (g.id === id ? { ...g, ...updates } : g)),
    }));
  },

  setSubjectRows: (rows) => {
    editMapping({ subjectRows: rows });
  },

  startImport: (subjects) => {
    // Pre-validate the execution profile before preparing. On failure we show
    // an inline error and block — we do NOT transition to the `failed` phase
    // (nothing has started yet).
    const global = useGlobalStore.getState();
    const selectedId = useProjectStore.getState().project?.uiState.import?.selectedProfileId;
    const profile = selectedId ? global.getProfileById(selectedId) : undefined;
    if (!profile) {
      set({
        profileError:
          "No execution profile is selected. Choose a valid profile before running import.",
      });
      return;
    }
    if (!global.profileValidationState[profile.id]?.valid) {
      set({
        profileError: `Execution profile "${profile.label}" is invalid. Fix it in Settings before running import.`,
      });
      return;
    }

    set((state) => {
      const rowsBySubject = new Map<string, SubjectRow>();
      for (const row of acceptedImportSettings().subjectRows) {
        if (!rowsBySubject.has(row.subject)) {
          rowsBySubject.set(row.subject, row);
        }
      }

      const selectedSubjectKeys = subjects ? new Set(subjects.map(portableKey)) : null;
      const importProgress = Object.fromEntries(
        Array.from(rowsBySubject.values()).map((row) => {
          const existing = state.importProgress[row.subject];
          const selected =
            selectedSubjectKeys === null || selectedSubjectKeys.has(portableKey(row.subject));
          if (!selected && existing) {
            return [row.subject, existing];
          }
          const status =
            existing && existing.status === "completed"
              ? ("completed" as const)
              : ("pending" as const);
          const duration =
            existing && existing.status === "completed" ? existing.duration : undefined;
          return [
            row.subject,
            {
              subject: row.subject,
              session: row.session,
              status,
              duration,
            },
          ];
        }),
      );

      return {
        importPhase: "preparing",
        importCompleted: false,
        importLog: [],
        importProgress,
        importRunning: false,
        importSummary: null,
        profileError: null,
      };
    });
  },

  addLogLines: (lines) => {
    if (lines.length === 0) return;
    set((state) => {
      const filtered: string[] = [];
      const currentLog = [...state.importLog];
      for (const line of lines) {
        const trimmed = line.trim();
        const isDup =
          currentLog.slice(-40).some((l) => l.trim() === trimmed) ||
          filtered.slice(-40).some((l) => l.trim() === trimmed);
        if (!isDup) {
          filtered.push(line);
        }
      }
      if (filtered.length === 0) return {};
      return {
        importLog: [...state.importLog, ...filtered],
      };
    });
  },

  markSubjectRunning: (subject, step) => {
    set((state) => {
      const current = subjectProgress(subject, state.importProgress[subject]);
      return {
        importProgress: {
          ...state.importProgress,
          [subject]: {
            ...current,
            status: "running",
            currentStep: step,
          },
        },
      };
    });
  },

  markSubjectDiagnosticFailure: (subject, message) => {
    set((state) => {
      const current = subjectProgress(subject, state.importProgress[subject]);
      if (current.status === "completed") return {};
      return {
        importProgress: { ...state.importProgress, [subject]: { ...current, error: message } },
      };
    });
  },

  bindImportRunSnapshot: (snapshot) => {
    if (
      snapshot.lifecycle === "preparing" &&
      (get().activeRunId ?? get().terminalRunId) !== snapshot.runId
    ) {
      set({ bidsValidation: { ...INITIAL_STATE.bidsValidation } });
    }
    const terminal = ["completed", "failed", "cancelled", "interrupted"].includes(
      snapshot.lifecycle,
    );
    set({
      activeRunId: terminal ? null : snapshot.runId,
      terminalRunId: terminal ? snapshot.runId : null,
      ownershipGeneration: snapshot.ownershipGeneration,
      nativeSnapshotUpdatedAtMs: snapshot.updatedAtMs,
      confirmationRequired: snapshot.confirmationRequired,
      importPhase: snapshot.lifecycle,
      importRunning: snapshot.lifecycle === "running" || snapshot.lifecycle === "cancelling",
      importRunError: snapshot.error?.message ?? null,
    });
    useImportStore.getState().reconcileImportRunSnapshot(snapshot);
  },

  reconcileImportRunSnapshot: (snapshot, lease) => {
    if (lease && (!isCurrentProjectLease(lease) || !isProjectWorkAccepted())) return;
    set((state) => {
      const known = state.activeRunId ?? state.terminalRunId;
      if (
        known !== snapshot.runId ||
        (state.ownershipGeneration !== null &&
          state.ownershipGeneration !== snapshot.ownershipGeneration) ||
        (state.nativeSnapshotUpdatedAtMs !== null &&
          snapshot.updatedAtMs < state.nativeSnapshotUpdatedAtMs) ||
        snapshotRegressesLifecycle(state.importPhase, snapshot.lifecycle) ||
        ((["completed", "failed", "cancelled", "interrupted"] as ImportPhase[]).includes(
          state.importPhase,
        ) &&
          !["completed", "failed", "cancelled", "interrupted"].includes(snapshot.lifecycle))
      )
        return {};
      const terminal = ["completed", "failed", "cancelled", "interrupted"].includes(
        snapshot.lifecycle,
      );
      const outcomes = new Map(
        snapshot.subjectOutcomes.map((outcome) => [outcome.subject, outcome]),
      );
      const importProgress = { ...state.importProgress };
      for (const subject of snapshot.selectedSubjects) {
        const current = subjectProgress(subject, importProgress[subject]);
        const outcome = outcomes.get(subject);
        const status = outcome?.committed
          ? "completed"
          : outcome?.outcome === "failed"
            ? "failed"
            : outcome?.outcome === "cancelled"
              ? "cancelled"
              : outcome?.outcome === "interrupted"
                ? "interrupted"
                : snapshot.lifecycle === "cancelled"
                  ? "cancelled"
                  : snapshot.lifecycle === "interrupted"
                    ? "interrupted"
                    : ["running", "finalizing", "cancelling"].includes(snapshot.lifecycle)
                      ? current.status === "completed"
                        ? "pending"
                        : current.status
                      : "pending";
        importProgress[subject] = {
          ...current,
          status,
          error: outcome?.error?.message ?? current.error,
        };
      }
      const committed = snapshot.subjectOutcomes.filter((outcome) => outcome.committed).length;
      return {
        activeRunId: terminal ? null : snapshot.runId,
        terminalRunId: terminal ? snapshot.runId : null,
        ownershipGeneration: snapshot.ownershipGeneration,
        nativeSnapshotUpdatedAtMs: snapshot.updatedAtMs,
        confirmationRequired: snapshot.confirmationRequired,
        importPhase: snapshot.lifecycle,
        importCompleted: snapshot.lifecycle === "completed",
        importRunning: snapshot.lifecycle === "running" || snapshot.lifecycle === "cancelling",
        importProgress,
        importSummary: terminal
          ? {
              succeeded: committed,
              failed: snapshot.selectedSubjects.length - committed,
              errors: snapshot.error ? [snapshot.error.message] : [],
            }
          : state.importSummary,
        importRunError: snapshot.error?.message ?? null,
        stagingPreflight: snapshot.error?.stagingIssues
          ? {
              ...state.stagingPreflight,
              status: "invalid",
              issues: snapshot.error.stagingIssues,
              error: null,
            }
          : state.stagingPreflight,
      };
    });
  },

  setSelectedProfileId: (id) => {
    void useProjectStore
      .getState()
      .submitEdit((project) => ({
        kind: "import",
        mapping: project.mappingState,
        preferences: {
          activeStep: project.uiState.import?.activeStep,
          ...(id === null ? {} : { selectedProfileId: id }),
        },
      }))
      .catch(() => undefined);
  },

  autoSelectProfile: () => {
    if (useProjectStore.getState().project?.uiState.import?.selectedProfileId) return;
    const { settings, profileValidationState } = useGlobalStore.getState();
    const firstValid = settings.executionProfiles.find(
      (p) => profileValidationState[p.id]?.valid === true,
    );
    if (firstValid) {
      get().setSelectedProfileId(firstValid.id);
    }
  },

  clearProfileError: () => {
    set({ profileError: null });
  },

  reconstructProgressFromLockFiles: (statuses, subjects, staleness) => {
    set((state) => {
      if (["running", "preparing", "finalizing", "cancelling"].includes(state.importPhase)) {
        return {};
      }

      const statusMap = new Map(statuses.map((s) => [s.subject, s]));
      const importProgress = { ...state.importProgress };

      for (const subject of subjects) {
        const lockStatus = statusMap.get(subject);
        const stale = staleness[subject] ?? false;
        const existing = importProgress[subject];

        if (lockStatus) {
          importProgress[subject] = {
            ...(existing ?? { subject, session: "" }),
            status: lockStatus.status,
            stale,
          };
        } else {
          importProgress[subject] = {
            ...(existing ?? { subject, session: "" }),
            status: "pending" as const,
            stale,
          };
        }

        if (!importProgress[subject].subject) {
          importProgress[subject].subject = subject;
        }
      }

      return { importProgress };
    });
  },

  resetImport: () => {
    latestBidsScan = undefined;
    validationTask = null;
    set(createInitialImportState());
  },

  // ---------------------------------------------------------------------------
  // BIDS Review Slice
  // ---------------------------------------------------------------------------

  startBidsScan: async (rootPath: string) => {
    if (useProjectStore.getState().project?.projectMeta.dataSource === "bids")
      void get().runBidsValidation();
    const request = Symbol();
    latestBidsScan = request;
    console.debug("[importStore] startBidsScan:", rootPath);
    try {
      const { detectedGroups, skippedSubjects } = await scanBidsSidecars(rootPath);
      if (latestBidsScan !== request) return;

      console.debug("[importStore] scan_bids_sidecars success:", {
        groups: detectedGroups.length,
        skipped: skippedSubjects.length,
      });

      set({
        bidsReview: {
          scanComplete: true,
          scanError: null,
          detectedGroups,
          skippedSubjects,
        },
      });
    } catch (err) {
      if (latestBidsScan !== request) return;
      const message = err instanceof Error ? err.message : String(err);
      console.error("[importStore] startBidsScan error:", message, err);
      set({
        bidsReview: {
          scanComplete: false,
          scanError: message,
          detectedGroups: [],
          skippedSubjects: [],
        },
      });
    }
  },

  setDetectedGroups: (groups) => {
    console.debug("[importStore] setDetectedGroups:", groups.length);
    set((state) => ({
      bidsReview: { ...state.bidsReview, detectedGroups: groups },
    }));
  },

  /**
   * Clear any previous scan error and re-run the BIDS sidecar scan.
   * @param rootPath - Absolute path to the BIDS project root directory.
   */
  retryBidsScan: async (rootPath: string) => {
    console.debug("[importStore] retryBidsScan:", rootPath);
    logAction("bids_scan_retry", { rootPath });
    set((state) => ({
      bidsReview: { ...state.bidsReview, scanError: null },
    }));
    await useImportStore.getState().startBidsScan(rootPath);
  },

  /**
   * Re-scan an already-confirmed BIDS project. This updates only the
   * session-only review slice; persisted project mapping is overwritten later
   * by confirmBidsReview after the user explicitly confirms.
   */
  rescanConfirmedBidsProject: async (rootPath: string) => {
    console.debug("[importStore] rescanConfirmedBidsProject:", rootPath);
    logAction("bids_confirmed_rescan", { rootPath });
    set({
      bidsReview: {
        scanComplete: false,
        scanError: null,
        detectedGroups: [],
        skippedSubjects: [],
      },
    });

    await useImportStore.getState().startBidsScan(rootPath);
  },

  /**
   * Reset BIDS review state and return to the landing/source-selection view.
   * The calling component must call `navigate("/")` separately.
   */
  backToLanding: () => {
    latestBidsScan = undefined;
    console.debug("[importStore] backToLanding");
    set({
      bidsReview: {
        scanComplete: false,
        scanError: null,
        detectedGroups: [],
        skippedSubjects: [],
      },
    });
  },

  resetBidsReview: () => {
    latestBidsScan = undefined;
    set({
      bidsReview: {
        scanComplete: false,
        scanError: null,
        detectedGroups: [],
        skippedSubjects: [],
      },
    });
  },
}));
