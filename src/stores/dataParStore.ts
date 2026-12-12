import { create } from "zustand";
import type { DataParState } from "../schemas/dataParSchema";
import type { AdvancedVisibility_Serialize as AdvancedVisibility } from "../generated/bindings";
import { useProjectStore } from "./projectStore";
import { captureProjectLease, isCurrentProjectLease } from "../lib/projectLifecycle";
import { FIELD_METADATA, M0_OPTIONS } from "../lib/dataParFieldMetadata";
import { PARAMETER_SWITCH_DEFAULTS } from "../generated/bindings";

export type DataParametersAdvancedVisibility = AdvancedVisibility;
export const DEFAULT_ADVANCED_VISIBILITY: AdvancedVisibility = {
  showAdvancedSections: false,
  showAdvancedM0Params: false,
  showAdvancedQuantification: false,
  showAdvancedGeneralSettings: false,
  showAdvancedASLProcessing: false,
  showAdvancedAtlases: false,
};
const EMPTY: DataParState = {};
export const acceptedDataPar = () => useProjectStore.getState().project?.dataPar ?? EMPTY;

const numericFields = new Set([
  "M0_GMScaleFactor",
  "BackgroundSuppressionNumberPulses",
  "Lambda",
  "T2art",
  "T1blood",
  "T1GM",
  "T1WM",
  "T2GM",
  "T2WM",
  "T2tissueMultiTE",
  "ATTSDBASIL",
  "SpikeRemovalThreshold",
  "SpikeRemovalAbsoluteThreshold",
  "MinimalROIVolume",
]);

// Mantine returns strings both for unfinished input ("0.") and complete decimals ("0.90").
function draftNumber(value: unknown): number {
  if (typeof value === "number") return value;
  return typeof value === "string" && /^-?(?:\d+|\d*\.\d+)$/.test(value) ? Number(value) : NaN;
}

function parameterValue(key: string, draft: unknown) {
  if (draft === undefined) return undefined;
  const label = FIELD_METADATA[key]?.label ?? key;
  if (key === "M0") {
    if (draft !== "__custom__" && M0_OPTIONS.some(({ value }) => value === draft)) return draft;
    const number = draftNumber(draft);
    if (!Number.isFinite(number))
      throw new Error("Enter a numeric custom M0 value or choose another M0 source.");
    return number;
  }
  if (key === "PVCNativeSpaceKernel" || key === "ExternalQuantificationSmoothGaussianMM") {
    if (Array.isArray(draft) && draft.length === 3) {
      if (draft.every((v) => v === "")) return undefined;
      const numbers = draft.map(draftNumber);
      if (numbers.every((n) => Number.isFinite(n) && n >= 0)) return numbers;
    }
    throw new Error(`${label}: enter three non-negative numbers or clear all three fields.`);
  }
  if (key === "TissueThreshold") {
    if (!Array.isArray(draft)) throw new Error(`${label}: enter a number for each atlas.`);
    const numbers = draft.map(draftNumber);
    const invalid = numbers.findIndex((n) => !(n >= 0 && n <= 1));
    if (invalid !== -1)
      throw new Error(`${label} for atlas ${invalid + 1}: enter a number from 0 to 1.`);
    return numbers;
  }
  if (key === "BackgroundSuppressionPulseTime" || key === "RepetitionTimePreparationM0") {
    if (Number.isFinite(draft) || (Array.isArray(draft) && draft.every(Number.isFinite)))
      return draft;
    throw new Error(
      `${label}: enter a number or a comma-separated list of numbers, or clear the field.`,
    );
  }
  if (numericFields.has(key) || typeof draft === "number") {
    if (draft === "") return undefined;
    const number = draftNumber(draft);
    if (!Number.isFinite(number))
      throw new Error(`${label}: enter a complete number or clear the field.`);
    if (key === "BackgroundSuppressionNumberPulses" && number < 0)
      throw new Error(`${label}: enter a non-negative number or clear the field.`);
    return number;
  }
  return draft;
}

interface ParameterDrafts {
  drafts: Record<string, unknown>;
  setDataParField: (field: keyof DataParState, value: unknown) => Promise<void>;
  clearDataParField: (field: keyof DataParState) => Promise<void>;
  confirmMissingSwitches: () => Promise<void>;
  setAdvancedVisibility: (values: Partial<AdvancedVisibility>) => Promise<void>;
  resetDataPar: () => void;
}

export const useDataParStore = create<ParameterDrafts>((set, get) => ({
  drafts: {},
  resetDataPar: () => set({ drafts: {} }),
  setDataParField: async (field, draft) => {
    const lease = captureProjectLease();
    const key = String(field);
    set({ drafts: { ...get().drafts, [key]: draft } });
    const isCurrent = () => isCurrentProjectLease(lease) && Object.is(get().drafts[key], draft);
    try {
      const value = parameterValue(key, draft);
      useProjectStore.getState().setDraftError(`dataPar.${key}`, null);
      await useProjectStore.getState().submitEdit((project) => {
        const values = { ...project.dataPar };
        if (value === undefined) delete values[key];
        else values[key] = value as DataParState[string];
        if (["Atlases", "TissueMasking", "TissueThreshold"].includes(key)) {
          if (key === "Atlases" && value === undefined) {
            delete values.TissueMasking;
            delete values.TissueThreshold;
          } else {
            const atlases = values.Atlases ?? ["Total", "DeepWM"];
            values.Atlases = atlases;
            values.TissueMasking = atlases.map(
              (atlas, index) => values.TissueMasking?.[index] ?? (atlas === "DeepWM" ? "WM" : "GM"),
            );
            values.TissueThreshold = atlases.map(
              (_, index) => values.TissueThreshold?.[index] ?? 0.7,
            );
          }
        }
        return {
          kind: "parameters",
          values,
          visibility: project.uiState.datapar?.advancedVisibility ?? DEFAULT_ADVANCED_VISIBILITY,
        };
      });
      if (isCurrent()) {
        const drafts = { ...get().drafts };
        delete drafts[key];
        set({ drafts });
        useProjectStore.getState().setDraftError(`dataPar.${key}`, null);
      }
    } catch (error) {
      if (isCurrent())
        useProjectStore
          .getState()
          .setDraftError(`dataPar.${key}`, error instanceof Error ? error.message : String(error));
      throw error;
    }
  },
  clearDataParField: (field) => get().setDataParField(field, undefined),
  confirmMissingSwitches: () =>
    useProjectStore.getState().submitEdit((project) => ({
      kind: "parameters",
      values: { ...PARAMETER_SWITCH_DEFAULTS, ...project.dataPar },
      visibility: project.uiState.datapar?.advancedVisibility ?? DEFAULT_ADVANCED_VISIBILITY,
    })),
  setAdvancedVisibility: (visibility) =>
    useProjectStore.getState().submitEdit((project) => ({
      kind: "parameters",
      values: project.dataPar,
      visibility: {
        ...(project.uiState.datapar?.advancedVisibility ?? DEFAULT_ADVANCED_VISIBILITY),
        ...visibility,
      },
    })),
}));
