import { create } from "zustand";
import { readAllSubjectQcOutputs, type SubjectQcOutputs } from "../lib/manifestQc";
import { type ManifestUiState, type ManifestVerdict } from "../schemas/project";
import type { ReviewerMode } from "../schemas/manifestSchemas";
import { useProjectStore } from "./projectStore";
import { exists, readTextFile } from "@tauri-apps/plugin-fs";
import { commands } from "../lib/ipc";
import { captureProjectLease, isCurrentProjectLease } from "../lib/projectLifecycle";
import type { SubjectInfo } from "../schemas/processingSchemas";

type FlatManifestVerdicts = Record<string, ManifestVerdict>;
type NestedManifestVerdicts = Record<string, FlatManifestVerdicts>;

export interface ReviewUnit {
  key: string;
  subjectSession: string;
  subject: string;
  session: string;
  run?: string;
  qcState: "available" | "no_info" | "unavailable";
}

// Slash cannot occur in a native visit path component. Visit keys remain unchanged.
export function reviewUnitKey(subjectSession: string, run?: string): string {
  return run === undefined ? subjectSession : `${subjectSession}/run/${run}`;
}

export function deriveReviewUnits(
  subjects: SubjectInfo[],
  qcData: Record<string, SubjectQcOutputs> | null,
  qcLoaded: boolean,
): ReviewUnit[] {
  return [...subjects]
    .sort((a, b) => a.subjectSession.localeCompare(b.subjectSession, undefined, { numeric: true }))
    .flatMap((info) => {
      const qcState =
        !qcLoaded || !qcData
          ? "unavailable"
          : info.subjectSession in qcData
            ? "available"
            : "no_info";
      const runs = info.hasASL
        ? [...new Set(info.aslRuns)].sort((a, b) => Number(a) - Number(b))
        : [];
      return [undefined, ...runs].map((run): ReviewUnit => ({
        key: reviewUnitKey(info.subjectSession, run),
        subjectSession: info.subjectSession,
        subject: info.subject,
        session: info.session,
        run,
        qcState,
      }));
    });
}

export function originalVerdict(
  manifest: ManifestUiState | undefined,
  reviewerId: string | undefined,
  unit: Pick<ReviewUnit, "subjectSession" | "run">,
): ManifestVerdict | undefined {
  if (!manifest?.reviewers.some(({ id }) => id === reviewerId) || !reviewerId) return undefined;
  return unit.run === undefined
    ? manifest.verdicts?.[reviewerId]?.[unit.subjectSession]
    : manifest.runVerdicts?.[reviewerId]?.[unit.subjectSession]?.[unit.run];
}

export function resolvedVerdict(
  manifest: Pick<ManifestUiState, "resolvedVerdicts" | "resolvedRunVerdicts"> | undefined,
  unit: Pick<ReviewUnit, "subjectSession" | "run">,
): ManifestVerdict | undefined {
  return unit.run === undefined
    ? manifest?.resolvedVerdicts?.[unit.subjectSession]
    : manifest?.resolvedRunVerdicts?.[unit.subjectSession]?.[unit.run];
}

export function reviewerCompletion(
  manifest: ManifestUiState | undefined,
  reviewerId: string,
  eligibleUnits: Pick<ReviewUnit, "subjectSession" | "run">[],
): number {
  return eligibleUnits.filter((unit) => originalVerdict(manifest, reviewerId, unit)).length;
}

export function evidenceChanged(
  verdict: ManifestVerdict | undefined,
  current: number | null | undefined,
): boolean | undefined {
  return !verdict?.setAt || current == null ? undefined : verdict.setAt !== current;
}

export interface ManifestDisagreement extends ReviewUnit {
  verdictsByReviewer: Record<string, ManifestVerdict>;
}

export type StaleVerdicts = Record<string, Set<string>>;

interface ManifestState {
  step: 0 | 1 | 2;
  filter: "all" | "neutral" | "pass" | "fail" | "no-info";
  staleVerdicts: StaleVerdicts;
  priorModulesMtimes: Record<string, number | null>;
  qcData: Record<string, SubjectQcOutputs> | null;
  qcLoaded: boolean;
  qcLoading: boolean;
  dataPar: Record<string, string | number | boolean> | null;
  setStep: (step: 0 | 1 | 2) => void;
  setFilter: (filter: ManifestState["filter"]) => void;
  loadPriorModulesMtimes: (subjectSessions: string[], isCurrent: () => boolean) => Promise<void>;
  computeStaleVerdicts: () => void;
  resetStep: () => void;
  resetManifest: () => void;
  loadQcData: (
    projectRoot: string,
    subjectSessions: string[],
    isCurrent: () => boolean,
  ) => Promise<void>;
  loadDataPar: (projectRoot: string, isCurrentVisit: () => boolean) => Promise<void>;
}

function createInitialManifestState() {
  return {
    step: 0 as const,
    filter: "all" as const,
    staleVerdicts: {} as StaleVerdicts,
    priorModulesMtimes: {},
    qcData: null,
    qcLoaded: false,
    qcLoading: false,
    dataPar: null,
  };
}

export function reviewerMode(manifest: ManifestUiState | undefined): ReviewerMode {
  return (manifest?.reviewers?.length ?? 0) >= 2 ? "multi" : "single";
}

function registeredReviewerVerdicts(manifest: ManifestUiState | undefined): NestedManifestVerdicts {
  const verdicts = manifest?.verdicts ?? {};
  return (manifest?.reviewers ?? []).reduce<NestedManifestVerdicts>((slices, reviewer) => {
    slices[reviewer.id] = verdicts[reviewer.id] ?? {};
    return slices;
  }, {});
}

export function deriveDisagreements(
  manifest: ManifestUiState | undefined,
  units: ReviewUnit[],
): ManifestDisagreement[] {
  if (reviewerMode(manifest) === "single") return [];
  return units.reduce<ManifestDisagreement[]>((rows, unit) => {
    if (unit.qcState === "no_info") return rows;
    const fullVerdicts: Record<string, ManifestVerdict> = {};
    for (const reviewer of manifest?.reviewers ?? []) {
      const verdict = originalVerdict(manifest, reviewer.id, unit);
      if (!verdict) return rows;
      fullVerdicts[reviewer.id] = verdict;
    }
    if (new Set(Object.values(fullVerdicts).map(({ status }) => status)).size > 1)
      rows.push({ ...unit, verdictsByReviewer: fullVerdicts });
    return rows;
  }, []);
}

function emptyStaleVerdicts(manifest: ManifestUiState | undefined): StaleVerdicts {
  return Object.fromEntries((manifest?.reviewers ?? []).map(({ id }) => [id, new Set<string>()]));
}

export const useManifestStore = create<ManifestState>((set, get) => ({
  ...createInitialManifestState(),

  setStep: (step) => set({ step }),

  setFilter: (filter) => set({ filter }),

  resetStep: () => set({ step: 0 }),

  resetManifest: () => set(createInitialManifestState()),

  loadPriorModulesMtimes: async (rosterIds, isCurrent) => {
    const lease = captureProjectLease();
    const project = useProjectStore.getState().project;
    const projectRoot = project?.projectMeta.rootPath;
    if (!projectRoot) return;
    const projectId = project?.projectMeta.id;
    const isCurrentProject = () => {
      if (!isCurrent()) return false;
      if (lease) return isCurrentProjectLease(lease);
      const currentProject = useProjectStore.getState().project;
      return (
        currentProject?.projectMeta.rootPath === projectRoot &&
        currentProject?.projectMeta.id === projectId
      );
    };
    const currentManifest = () => useProjectStore.getState().project?.uiState?.manifest;

    const manifest = project?.uiState?.manifest;
    const verdicts = (manifest?.reviewers ?? []).flatMap(({ id }) => [
      ...Object.keys(manifest?.verdicts?.[id] ?? {}),
      ...Object.keys(manifest?.runVerdicts?.[id] ?? {}),
    ]);

    if (!isCurrentProject()) return;

    const subjectSessions = Array.from(new Set([...rosterIds, ...verdicts]));
    set({ priorModulesMtimes: {}, staleVerdicts: emptyStaleVerdicts(manifest) });

    if (subjectSessions.length === 0) {
      const activeManifest = currentManifest();
      set({
        staleVerdicts: emptyStaleVerdicts(activeManifest),
        priorModulesMtimes: {},
      });
      return;
    }

    try {
      const mtimes = await commands.readPriorModulesMtimes(projectRoot, subjectSessions);
      if (!isCurrentProject()) return;
      set({ priorModulesMtimes: mtimes });
      get().computeStaleVerdicts();
    } catch (err) {
      console.warn("[manifestStore] failed to read prior modules mtimes for staleness", err);
      if (!isCurrentProject()) return;
      const activeManifest = currentManifest();
      set({
        staleVerdicts: emptyStaleVerdicts(activeManifest),
      });
    }
  },

  computeStaleVerdicts: () => {
    const project = useProjectStore.getState().project;
    const manifest = project?.uiState?.manifest;
    const priorModulesMtimes = get().priorModulesMtimes;

    const staleByReviewer = Object.fromEntries(
      Object.entries(registeredReviewerVerdicts(manifest)).map(([reviewerId, verdicts]) => {
        const stale = new Set<string>();
        for (const [subjectSession, verdict] of Object.entries(verdicts)) {
          if (evidenceChanged(verdict, priorModulesMtimes[subjectSession])) {
            stale.add(subjectSession);
          }
        }
        for (const [visit, runs] of Object.entries(manifest?.runVerdicts?.[reviewerId] ?? {})) {
          for (const [run, verdict] of Object.entries(runs)) {
            if (evidenceChanged(verdict, priorModulesMtimes[visit]))
              stale.add(reviewUnitKey(visit, run));
          }
        }
        return [reviewerId, stale];
      }),
    );
    set({ staleVerdicts: staleByReviewer });
  },

  loadQcData: async (projectRoot, subjectSessions, isCurrentVisit) => {
    const lease = captureProjectLease();
    const isCurrent = () => isCurrentVisit() && (!lease || isCurrentProjectLease(lease));
    if (!isCurrent()) return;
    set({ qcData: null, qcLoaded: false, qcLoading: true });
    try {
      const data = subjectSessions.length
        ? await readAllSubjectQcOutputs(projectRoot, subjectSessions)
        : {};
      if (!isCurrent()) return;
      set({ qcData: data, qcLoaded: true, qcLoading: false });
    } catch (err) {
      if (!isCurrent()) return;
      console.warn("[manifestStore] failed to load QC data", err);
      set({ qcData: null, qcLoaded: true, qcLoading: false });
    }
  },

  loadDataPar: async (projectRoot, isCurrentVisit) => {
    const lease = captureProjectLease();
    const isCurrent = () => isCurrentVisit() && (!lease || isCurrentProjectLease(lease));
    if (!isCurrent()) return;
    set({ dataPar: null });
    const path = `${projectRoot}/derivatives/ExploreASL/dataPar.json`;
    try {
      if (await exists(path)) {
        if (!isCurrent()) return;
        const raw = await readTextFile(path);
        if (!isCurrent()) return;
        const parsed = JSON.parse(raw);
        set({ dataPar: parsed });
      } else {
        if (!isCurrent()) return;
        set({ dataPar: null });
      }
    } catch (err) {
      if (!isCurrent()) return;
      console.warn("[manifestStore] failed to load dataPar.json", err);
      set({ dataPar: null });
    }
  },
}));
