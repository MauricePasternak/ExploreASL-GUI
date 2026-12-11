import { comboboxTestIds } from "../common/comboboxTestIds";
import { segmentedControlTestIds } from "../common/segmentedControlTestIds";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  Badge,
  Box,
  Button,
  Group,
  NativeSelect,
  Paper,
  SegmentedControl,
  Select,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { DataTable, type DataTableColumn } from "mantine-datatable";
import "./Manifest.css";

import { originalVerdict, useManifestStore, type ReviewUnit } from "../../stores/manifestStore";
import {
  acquiredRuns,
  acquiredVisits,
  endpointLabel,
  PAIR_CHOICES,
  pairIdentity,
} from "../../lib/visitPairReview";
import { commands, unwrap } from "../../lib/ipc";
import { isActiveRunPhase } from "../../lib/runActivity";
import type { PairReviewFreshness } from "../../generated/bindings";
import VisitPairReviewDialog, { type PairReviewEntry } from "./VisitPairReviewDialog";
import { useProjectStore } from "../../stores/projectStore";
import { useProcessingStore } from "../../stores/processingStore";
import type { MetadataGroup, SubjectRow } from "../../schemas/importSchemas";
import { FAIL_REASON_LABELS } from "../../schemas/manifestSchemas";
import {
  MANIFEST_FAIL_REASONS,
  canAccessPhase,
  type ManifestVerdict,
  type ManifestFailReason,
} from "../../schemas/project";

import LogViewerModal from "../processing/LogViewerModal";

import ReportViewerModal from "../processing/ReportViewerModal";
import { useSubjectViewers } from "../processing/useSubjectViewers";
import type { ModuleDisplayStatus } from "../processing/SubjectSelection.helpers";
import { resolveLogBadge, resolveModuleDisplay } from "../processing/SubjectSelection.helpers";
import { StatusIcon } from "../processing/SubjectSelection";
import { indexSubjectStatuses } from "../processing/subjectStatusIndex";
import { captureProjectLease, isCurrentProjectLease } from "../../lib/projectLifecycle";
import QcMetricsPopover from "./QcMetricsPopover";
import type { SubjectInfo } from "../../schemas/processingSchemas";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type DisplayVerdict = "neutral" | "pass" | "fail" | "no-info";
type FilterValue = "all" | "neutral" | "pass" | "fail" | "no-info" | "stale";

interface QcRow extends ReviewUnit {
  groupLabel: string;
  structuralStatus: ModuleDisplayStatus;
  aslStatus: ModuleDisplayStatus;
  noInfo: boolean;
  displayedVerdict: DisplayVerdict;
  storedVerdict?: ManifestVerdict;
  reason?: ManifestFailReason;
  notes?: string;
  aslRuns: string[];
}

interface QcSelectionTableProps {
  availableSubjects: SubjectInfo[];
  units: ReviewUnit[];
  statusesReady: boolean;
  reviewerId?: string;
  draftState: [QcSelectionDrafts, Dispatch<SetStateAction<QcSelectionDrafts>>];
}

type FlatManifestVerdicts = Record<string, ManifestVerdict>;
type PendingFails = Map<string, string | undefined>;
type PendingFailsByScope = Map<string, PendingFails>;

export interface QcSelectionDrafts {
  pendingFails: PendingFailsByScope;
  notes: Map<string, Map<string, string>>;
}

const EMPTY_STALE_VERDICTS = new Set<string>();
const EMPTY_PENDING_FAILS: PendingFails = new Map();

function isManifestFailReason(value: string): value is ManifestFailReason {
  return MANIFEST_FAIL_REASONS.some((reason) => reason === value);
}

function staleVerdictSlice(
  value: Record<string, Set<string>>,
  reviewerId: string | undefined,
): Set<string> {
  return reviewerId ? (value[reviewerId] ?? EMPTY_STALE_VERDICTS) : EMPTY_STALE_VERDICTS;
}

const FILTER_OPTIONS: { label: string; value: FilterValue }[] = [
  { label: "All", value: "all" },
  { label: "Neutral", value: "neutral" },
  { label: "Pass", value: "pass" },
  { label: "Fail", value: "fail" },
  { label: "No Info", value: "no-info" },
  { label: "Stale", value: "stale" },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function QcSelectionTable({
  availableSubjects,
  units,
  statusesReady,
  reviewerId,
  draftState,
}: QcSelectionTableProps) {
  const subjectStatuses = useProcessingStore((s) => s.subjectStatuses);
  const processingPhase = useProcessingStore((s) => s.processingPhase);
  const mappingState = useProjectStore((s) => s.project?.mappingState);
  const reviewers = useProjectStore((s) => s.project?.uiState?.manifest?.reviewers);
  const activeReviewerId = useProjectStore((s) => s.project?.uiState?.manifest?.activeReviewerId);
  const selectedReviewerId = reviewerId ?? activeReviewerId;
  const scopedReviewerId = reviewers?.some((reviewer) => reviewer.id === selectedReviewerId)
    ? selectedReviewerId
    : undefined;
  const verdictScopeKey = scopedReviewerId ?? "unselected";
  const manifest = useProjectStore((s) => s.project?.uiState?.manifest);
  const staleVerdicts = useManifestStore((s) =>
    staleVerdictSlice(s.staleVerdicts, scopedReviewerId),
  );
  const qcData = useManifestStore((s) => s.qcData);
  const unitsByKey = useMemo(() => new Map(units.map((unit) => [unit.key, unit])), [units]);
  const verdicts = useMemo<FlatManifestVerdicts>(
    () =>
      Object.fromEntries(
        units.flatMap((unit) => {
          const verdict = originalVerdict(manifest, scopedReviewerId, unit);
          return verdict ? [[unit.key, verdict]] : [];
        }),
      ),
    [manifest, scopedReviewerId, units],
  );
  const projectRoot = useProjectStore((s) => s.project?.projectMeta.rootPath);
  const project = useProjectStore((s) => s.project);
  const [pairEntry, setPairEntry] = useState<PairReviewEntry | null>(null);
  const comparisonVisits = useMemo(() => acquiredVisits(availableSubjects), [availableSubjects]);
  const canCompare =
    !!project &&
    canAccessPhase(project, "manifest") &&
    !!scopedReviewerId &&
    !isActiveRunPhase(processingPhase);

  const {
    structuralLogInfo,
    aslLogInfo,
    existingReports,
    handleViewLog,
    openReport,
    logModal,
    reportModal,
  } = useSubjectViewers(projectRoot, processingPhase);
  const { module: modalModule, subjectSession: modalSubjectSession } = logModal;

  const [filter, setFilter] = useState<FilterValue>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [query, setQuery] = useState("");
  const [visit, setVisit] = useState("");
  const [drafts, setDrafts] = draftState;
  const pendingFailsByScope = drafts.pendingFails;
  const pendingFails = pendingFailsByScope.get(verdictScopeKey) ?? EMPTY_PENDING_FAILS;
  const notesDrafts = drafts.notes.get(verdictScopeKey);

  const updatePendingFails = useCallback(
    (update: (pendingFails: PendingFails) => void) => {
      setDrafts((previous) => {
        const next = new Map(previous.pendingFails);
        const previousSlice = next.get(verdictScopeKey);
        const pendingFailsForScope = new Map(next.get(verdictScopeKey));
        update(pendingFailsForScope);
        if (!previousSlice?.size && !pendingFailsForScope.size) return previous;
        if (pendingFailsForScope.size === 0) {
          next.delete(verdictScopeKey);
        } else {
          next.set(verdictScopeKey, pendingFailsForScope);
        }
        return { ...previous, pendingFails: next };
      });
    },
    [verdictScopeKey, setDrafts],
  );

  const updateNotesDraft = useCallback(
    // A supplied third argument is an ACK, including an explicitly submitted undefined.
    (
      subjectSession: string,
      notes: string | undefined,
      ...acknowledgement: [] | [submittedNotes: string | undefined]
    ) => {
      setDrafts((previous) => {
        const previousSlice = previous.notes.get(verdictScopeKey);
        if (notes === undefined && !previousSlice?.has(subjectSession)) return previous;
        if (acknowledgement.length && previousSlice?.get(subjectSession) !== acknowledgement[0])
          return previous;
        const next = new Map(previous.notes);
        const slice = new Map(next.get(verdictScopeKey));
        if (notes === undefined) slice.delete(subjectSession);
        else slice.set(subjectSession, notes);
        if (slice.size) next.set(verdictScopeKey, slice);
        else next.delete(verdictScopeKey);
        return { ...previous, notes: next };
      });
    },
    [setDrafts, verdictScopeKey],
  );

  const groupMap = useMemo(() => {
    const groups: MetadataGroup[] = (mappingState as Record<string, unknown> | null)?.metadataGroups
      ? ((mappingState as Record<string, unknown>).metadataGroups as MetadataGroup[])
      : [];
    const map = new Map<string, MetadataGroup>();
    for (const group of groups) {
      map.set(group.id, group);
    }
    return map;
  }, [mappingState]);

  const rowGroupMap = useMemo(() => {
    const rows: SubjectRow[] = (mappingState as Record<string, unknown> | null)?.subjectRows
      ? ((mappingState as Record<string, unknown>).subjectRows as SubjectRow[])
      : [];
    const map = new Map<string, string>();
    for (const row of rows) {
      const cleanSub = row.subject.replace(/^sub-/, "");
      map.set(`${cleanSub}_${row.session}`, row.groupId);
    }
    return map;
  }, [mappingState]);

  const statusIndex = useMemo(
    () => indexSubjectStatuses(statusesReady ? subjectStatuses : []),
    [subjectStatuses, statusesReady],
  );

  const handleVerdictChange = useCallback(
    (subjectSession: string, value: string) => {
      const unit = unitsByKey.get(subjectSession)!;
      if (value === "pass") {
        updateNotesDraft(subjectSession, undefined);
        updatePendingFails((pendingFailsForScope) => pendingFailsForScope.delete(subjectSession));
        useProjectStore
          .getState()
          .setManifestVerdict(unit.subjectSession, "pass", {}, scopedReviewerId, unit.run)
          .catch(() => undefined);
      } else if (value === "fail") {
        updatePendingFails((pendingFailsForScope) =>
          pendingFailsForScope.set(subjectSession, undefined),
        );
      } else if (value === "neutral") {
        updateNotesDraft(subjectSession, undefined);
        updatePendingFails((pendingFailsForScope) => pendingFailsForScope.delete(subjectSession));
        useProjectStore
          .getState()
          .removeManifestVerdict(unit.subjectSession, scopedReviewerId, unit.run)
          .catch(() => undefined);
      }
    },
    [scopedReviewerId, updatePendingFails, updateNotesDraft, unitsByKey],
  );

  const handleReasonChange = useCallback(
    (subjectSession: string, reason: string | null) => {
      if (!reason) return;
      if (!isManifestFailReason(reason)) return;
      const notes = notesDrafts?.get(subjectSession) ?? verdicts[subjectSession]?.notes;
      updatePendingFails((pendingFailsForScope) =>
        pendingFailsForScope.set(subjectSession, reason),
      );
      if (Array.from(notes ?? "").length > 500) return;
      const lease = captureProjectLease();
      const unit = unitsByKey.get(subjectSession)!;
      useProjectStore
        .getState()
        .setManifestVerdict(
          unit.subjectSession,
          "fail",
          { reason, ...(notes !== undefined ? { notes } : {}) },
          scopedReviewerId,
          unit.run,
        )
        .then(() => {
          if (!isCurrentProjectLease(lease)) return;
          updatePendingFails((pending) => {
            if (pending.get(subjectSession) === reason) pending.delete(subjectSession);
          });
          updateNotesDraft(subjectSession, undefined, notes);
        })
        .catch(() => undefined);
    },
    [scopedReviewerId, updatePendingFails, notesDrafts, verdicts, updateNotesDraft, unitsByKey],
  );

  const handleNotesBlur = useCallback(
    (subjectSession: string, notes: string) => {
      const current = verdicts[subjectSession];
      if (Array.from(notes).length > 500) return;
      if (pendingFails.has(subjectSession)) {
        const reason = pendingFails.get(subjectSession);
        if (reason) handleReasonChange(subjectSession, reason);
        return;
      }
      if (!current) return;
      const lease = captureProjectLease();
      const unit = unitsByKey.get(subjectSession)!;
      useProjectStore
        .getState()
        .setManifestVerdict(
          unit.subjectSession,
          current.status,
          { reason: current.reason, notes: notes || undefined },
          scopedReviewerId,
          unit.run,
        )
        .then(() => {
          if (isCurrentProjectLease(lease)) updateNotesDraft(subjectSession, undefined, notes);
        })
        .catch(() => undefined);
    },
    [verdicts, scopedReviewerId, pendingFails, handleReasonChange, updateNotesDraft, unitsByKey],
  );

  const rows: QcRow[] = useMemo(() => {
    const inventory = new Map(availableSubjects.map((info) => [info.subjectSession, info]));
    return units.map((unit) => {
      const info = inventory.get(unit.subjectSession)!;
      const structuralStatus = resolveModuleDisplay(info, "structural", statusIndex);
      const aslStatus = resolveModuleDisplay(info, "asl", statusIndex);
      const cleanSs = info.subjectSession.replace(/^sub-/, "");
      const groupId = rowGroupMap.get(cleanSs);
      const groupLabel = groupId ? (groupMap.get(groupId)?.label ?? "Ungrouped") : "Ungrouped";
      const verdict = verdicts[unit.key];
      const noInfo = unit.qcState === "no_info";

      let displayedVerdict: DisplayVerdict = "neutral";
      if (noInfo) {
        displayedVerdict = "no-info";
      } else if (verdict) {
        displayedVerdict = verdict.status;
      }

      return {
        ...unit,
        groupLabel,
        structuralStatus,
        aslStatus,
        noInfo,
        displayedVerdict,
        storedVerdict: verdict,
        reason: verdict?.reason,
        notes: verdict?.notes,
        aslRuns: info.aslRuns || [],
      };
    });
  }, [availableSubjects, units, statusIndex, rowGroupMap, groupMap, verdicts]);

  const handleViewReport = useCallback(
    (row: QcRow, module: "structural" | "asl") => {
      openReport(row.subjectSession, module, row.run && module === "asl" ? [row.run] : row.aslRuns);
    },
    [openReport],
  );

  const modalRunErrorMap = useMemo(() => {
    const files =
      modalModule === "structural"
        ? structuralLogInfo.get(modalSubjectSession)
        : aslLogInfo.get(modalSubjectSession);
    const row = rows.find((r) => r.subjectSession === modalSubjectSession);
    const moduleIncomplete =
      modalModule === "structural"
        ? row?.structuralStatus === "incomplete"
        : row?.aslStatus === "incomplete";
    if (!files) return {};
    const map: Record<string, boolean> = {};
    for (const f of files) {
      map[f.filename] = f.hasError || !!moduleIncomplete;
    }
    return map;
  }, [modalModule, modalSubjectSession, structuralLogInfo, aslLogInfo, rows]);

  const filterCounts = useMemo(() => {
    const counts: Record<FilterValue, number> = {
      all: rows.length,
      neutral: 0,
      pass: 0,
      fail: 0,
      "no-info": 0,
      stale: 0,
    };
    for (const row of rows) {
      if (!row.noInfo && staleVerdicts.has(row.key)) counts.stale++;
      if (pendingFails.has(row.key)) {
        counts.fail++;
      } else {
        counts[row.displayedVerdict]++;
      }
    }
    return counts;
  }, [rows, pendingFails, staleVerdicts]);

  const filteredRows = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return rows.filter((row) => {
      if (search && !`${row.subject} ${row.groupLabel}`.toLocaleLowerCase().includes(search))
        return false;
      if (visit && row.session !== visit) return false;
      if (filter === "all") return true;
      if (filter === "stale") return !row.noInfo && staleVerdicts.has(row.key);
      if (pendingFails.has(row.key)) return filter === "fail";
      return row.displayedVerdict === filter;
    });
  }, [rows, filter, pendingFails, query, visit, staleVerdicts]);

  const currentPage = Math.min(page, Math.max(1, Math.ceil(filteredRows.length / pageSize)));

  const paginatedRows = useMemo(() => {
    const from = (currentPage - 1) * pageSize;
    return filteredRows.slice(from, from + pageSize);
  }, [filteredRows, currentPage, pageSize]);

  const renderModuleEvidence = useCallback(
    (row: QcRow, module: "structural" | "asl") => {
      const status = module === "structural" ? row.structuralStatus : row.aslStatus;
      const files = (module === "structural" ? structuralLogInfo : aslLogInfo).get(
        row.subjectSession,
      );
      const logBadge = resolveLogBadge(status, files);
      const hasReport =
        existingReports.has(`${row.subjectSession}:${module}`) ||
        (module === "asl" && existingReports.has(`${row.subjectSession}:m0`));
      return (
        <Stack gap={4} align="start" data-testid={`qc-${module}-evidence-${row.key}`}>
          {row.run && (
            <Text size="xs" c="dimmed" data-testid={`qc-visit-evidence-${row.key}-${module}`}>
              Visit evidence
            </Text>
          )}
          <Group gap={4} wrap="nowrap">
            <StatusIcon status={status} processingPhase={processingPhase} />
            <Text size="xs" tt="capitalize">
              {status}
            </Text>
          </Group>
          {status !== "skipped" && (
            <>
              {logBadge === "no-logs" ? (
                <Text size="xs" c="dimmed" data-testid={`no-${module}-logs`}>
                  No Logs
                </Text>
              ) : (
                <Button
                  size="compact-xs"
                  color={logBadge === "errors" ? "red" : "blue"}
                  variant="subtle"
                  onClick={() => handleViewLog(row.subjectSession, module)}
                  aria-label={`View ${module} ${logBadge === "errors" ? "errors" : "logs"} for ${row.subjectSession}`}
                  data-testid={`view-${module}-${logBadge === "errors" ? "errors" : "logs"}`}
                >
                  {logBadge === "errors" ? "View Errors" : "View Logs"}
                </Button>
              )}
              {hasReport ? (
                <Button
                  size="compact-xs"
                  color="blue"
                  variant="subtle"
                  onClick={() => handleViewReport(row, module)}
                  aria-label={`View ${status === "outdated" ? "outdated " : ""}${module} report for ${row.subjectSession}`}
                  data-testid={`view-${module}-report`}
                >
                  {status === "outdated" ? "View Outdated Report" : "View Report"}
                </Button>
              ) : (
                <Text size="xs" c="dimmed" data-testid={`no-${module}-report`}>
                  No Report
                </Text>
              )}
            </>
          )}
        </Stack>
      );
    },
    [
      structuralLogInfo,
      aslLogInfo,
      existingReports,
      processingPhase,
      handleViewLog,
      handleViewReport,
    ],
  );

  const columns: DataTableColumn<QcRow>[] = useMemo(
    () => [
      {
        accessor: "subject",
        title: "Subject / Session (visit)",
        render: (row) => (
          <Stack gap={2} align="start">
            <Text size="sm" fw={600} ff="monospace">
              {row.subject.replace(/^sub-/, "")}
            </Text>
            <Text size="xs" c="dimmed">
              Session {row.session}
            </Text>
            <Text size="xs" data-testid={`qc-unit-${row.key}`}>
              {row.run ? `ASL run ${row.run}` : "Visit"}
            </Text>
            {comparisonVisits.some(
              (visit) =>
                visit.subjectSession === row.subjectSession &&
                (!row.run || acquiredRuns(visit).includes(row.run)),
            ) && (
              <Button
                size="compact-xs"
                variant="subtle"
                disabled={!canCompare}
                data-testid={`compare-visits-${row.key}`}
                data-pair-review-launcher
                onClick={() => {
                  if (!canCompare || !project) return;
                  const visit = comparisonVisits.find(
                    (visit) => visit.subjectSession === row.subjectSession,
                  )!;
                  const runs = acquiredRuns(visit);
                  setPairEntry({
                    origin: "Manifest",
                    generation: project.activationGeneration,
                    reference: {
                      subjectSession: row.subjectSession,
                      run: row.run ?? (runs.length === 1 ? runs[0] : ""),
                    },
                    reviewerId: scopedReviewerId,
                  });
                }}
              >
                Compare visits…
              </Button>
            )}
            <QcMetricsPopover
              subjectSession={row.key}
              metrics={qcData?.[row.subjectSession]}
              dropdownTestId={`qc-metrics-${row.key}`}
            />
          </Stack>
        ),
      },
      {
        accessor: "groupLabel",
        title: "Metadata group",
      },
      {
        accessor: "structuralStatus",
        title: "Structural",
        render: (row) => renderModuleEvidence(row, "structural"),
      },
      {
        accessor: "aslStatus",
        title: "ASL",
        render: (row) => renderModuleEvidence(row, "asl"),
      },
      {
        accessor: "verdict",
        title: "Reviewer verdict",
        render: (row) => {
          if (row.noInfo) {
            return (
              <Stack gap={4} align="start">
                <Badge color="gray" data-testid={`no-info-badge-${row.key}`}>
                  No Info
                </Badge>
                <Text size="xs" c="dimmed">
                  Absent after successful QC load; not a verdict.
                </Text>
              </Stack>
            );
          }

          const isPendingFail = pendingFails.has(row.key);
          const reasonValue = pendingFails.get(row.key);
          const effectiveVerdict = isPendingFail ? "fail" : row.displayedVerdict;
          const segValue = effectiveVerdict === "no-info" ? "neutral" : effectiveVerdict;

          return (
            <Box className="manifest-decision" data-testid={`qc-decision-${row.key}`}>
              <SegmentedControl
                size="xs"
                aria-label={`Verdict for ${row.key}`}
                data={[
                  { value: "neutral", label: "Neutral" },
                  { value: "pass", label: "Pass" },
                  { value: "fail", label: "Fail" },
                ]}
                value={segValue}
                disabled={row.noInfo}
                onChange={(v) => handleVerdictChange(row.key, v)}
                {...segmentedControlTestIds(`verdict-control-${row.key}`)}
              />
              {effectiveVerdict === "fail" && (
                <Select
                  size="xs"
                  data={Object.entries(FAIL_REASON_LABELS).map(([v, l]) => ({
                    value: v,
                    label: l,
                  }))}
                  value={(isPendingFail ? reasonValue : row.reason) ?? null}
                  onChange={(v) => handleReasonChange(row.key, v)}
                  label="Fail reason"
                  placeholder="Choose required reason"
                  error={
                    isPendingFail && !reasonValue
                      ? "Reason required · previous accepted verdict unchanged"
                      : undefined
                  }
                  aria-label={`Failure reason for ${row.key}`}
                  {...comboboxTestIds(`verdict-reason-${row.key}`)}
                />
              )}
              {effectiveVerdict !== "neutral" && (
                <TextInput
                  size="xs"
                  className="manifest-notes"
                  label="Notes (optional)"
                  aria-label={`Notes for ${row.key}`}
                  value={notesDrafts?.get(row.key) ?? row.notes ?? ""}
                  onChange={(event) => updateNotesDraft(row.key, event.currentTarget.value)}
                  onBlur={(e) => {
                    if (
                      !pairEntry &&
                      !(
                        e.relatedTarget instanceof Element &&
                        e.relatedTarget.closest("[data-pair-review-launcher]")
                      )
                    )
                      handleNotesBlur(row.key, e.currentTarget.value);
                  }}
                  error={
                    Array.from(notesDrafts?.get(row.key) ?? row.notes ?? "").length > 500
                      ? "Maximum 500 Unicode characters"
                      : undefined
                  }
                  data-testid={`verdict-notes-${row.key}`}
                />
              )}
              {staleVerdicts.has(row.key) && (
                <Badge
                  size="xs"
                  color="orange"
                  style={{ flexShrink: 0 }}
                  data-testid={`stale-badge-${row.key}`}
                >
                  Stale
                </Badge>
              )}
            </Box>
          );
        },
      },
    ],
    [
      pendingFails,
      handleVerdictChange,
      handleReasonChange,
      handleNotesBlur,
      staleVerdicts,
      renderModuleEvidence,
      notesDrafts,
      updateNotesDraft,
      qcData,
      comparisonVisits,
      canCompare,
      project,
      scopedReviewerId,
      pairEntry,
    ],
  );

  const handleBulkMarkPass = useCallback(() => {
    const lease = captureProjectLease();
    for (const row of rows) {
      if (
        row.run === undefined &&
        row.structuralStatus === "complete" &&
        row.aslStatus === "complete" &&
        !row.noInfo
      ) {
        const previousNotesDraft = notesDrafts?.get(row.subjectSession);
        const hadPendingFail = pendingFails.has(row.subjectSession);
        const previousPendingFail = pendingFails.get(row.subjectSession);
        useProjectStore
          .getState()
          .setManifestVerdict(row.subjectSession, "pass", {}, scopedReviewerId)
          .then(() => {
            if (!isCurrentProjectLease(lease)) return;
            updatePendingFails((pending) => {
              if (
                pending.has(row.subjectSession) === hadPendingFail &&
                pending.get(row.subjectSession) === previousPendingFail
              )
                pending.delete(row.subjectSession);
            });
            updateNotesDraft(row.subjectSession, undefined, previousNotesDraft);
          })
          .catch(() => undefined);
      }
    }
  }, [rows, scopedReviewerId, updatePendingFails, updateNotesDraft, notesDrafts, pendingFails]);

  return (
    <Stack gap="sm" data-testid="qc-selection-table">
      <SavedVisitComparisons reviewerId={scopedReviewerId} onOpen={setPairEntry} />
      <Box className="manifest-review-tools" data-testid="qc-review-tools">
        <SegmentedControl
          size="xs"
          className="manifest-status-filter"
          aria-label="Filter QC verdicts"
          value={filter}
          onChange={(val) => {
            setFilter(val as FilterValue);
            setPage(1);
          }}
          data={FILTER_OPTIONS.map((opt) => ({
            ...opt,
            label: (
              <Text span size="sm" style={{ whiteSpace: "nowrap" }}>
                {opt.label} ·{" "}
                <span data-testid={`qc-filter-count-${opt.value}`}>{filterCounts[opt.value]}</span>
              </Text>
            ),
          }))}
          {...segmentedControlTestIds("qc-filter")}
        />
        <Group gap="xs" align="end" className="manifest-search-tools" data-testid="qc-search-tools">
          <TextInput
            size="sm"
            label="Search subject or group"
            value={query}
            className="manifest-search"
            data-testid="qc-search"
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              setPage(1);
            }}
          />
          <NativeSelect
            size="sm"
            label="Visit (GUI Session)"
            value={visit}
            data={[
              { value: "", label: "All visits" },
              ...Array.from(new Set(rows.map((row) => row.session)))
                .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
                .map((value) => ({ value, label: value })),
            ]}
            data-testid="qc-visit-filter"
            onChange={(event) => {
              setVisit(event.currentTarget.value);
              setPage(1);
            }}
          />
          <Button
            size="sm"
            variant="default"
            onClick={handleBulkMarkPass}
            disabled={!statusesReady}
            data-testid="bulk-mark-pass"
          >
            Mark complete visits→Pass
          </Button>
        </Group>
      </Box>
      <Text size="xs" c="dimmed" data-testid="qc-bulk-scope">
        Bulk Pass covers visits only with both modules Complete, across pages and filters; only this
        reviewer's visit decisions change. ASL runs require independent review. Metrics and logs are
        visit evidence.
      </Text>

      <Box className="manifest-table-frame" data-testid="qc-table-frame">
        <DataTable
          classNames={{ root: "manifest-editor", table: "manifest-qc-table" }}
          records={paginatedRows}
          columns={columns}
          idAccessor="key"
          highlightOnHover
          borderRadius="sm"
          withTableBorder
          page={currentPage}
          onPageChange={setPage}
          totalRecords={filteredRows.length}
          recordsPerPage={pageSize}
          recordsPerPageOptions={[10, 25, 50]}
          onRecordsPerPageChange={(value) => {
            setPageSize(value);
            setPage(1);
          }}
          recordsPerPageLabel="Entries per page"
          paginationWithEdges
          paginationSize="sm"
          getPaginationControlProps={(control) => ({
            "data-testid": `qc-verdict-table-page-${control}`,
            "aria-label": `${control[0].toUpperCase()}${control.slice(1)} page`,
          })}
          getPaginationItemProps={(page) => ({ "data-testid": `qc-verdict-table-page-${page}` })}
          minHeight={240}
          height="auto"
          scrollAreaProps={{
            type: "auto",
            viewportProps: {
              tabIndex: 0,
              role: "region",
              "aria-label": "QC work list",
              ...{ "data-testid": "qc-table-scroll" },
            },
          }}
          data-testid="qc-verdict-table"
        />
      </Box>
      <LogViewerModal {...logModal} runErrorMap={modalRunErrorMap} />
      <ReportViewerModal {...reportModal} />
      <VisitPairReviewDialog
        entry={pairEntry}
        inventory={availableSubjects}
        runDrafts={drafts}
        onClose={() => setPairEntry(null)}
      />
    </Stack>
  );
}

function SavedVisitComparisons({
  reviewerId,
  onOpen,
}: {
  reviewerId?: string;
  onOpen: (entry: PairReviewEntry) => void;
}) {
  const project = useProjectStore((s) => s.project);
  const reviews = reviewerId ? project?.uiState.manifest.pairReviews?.[reviewerId] : undefined;
  const [freshness, setFreshness] = useState<{
    key: string;
    values: Record<string, PairReviewFreshness>;
  } | null>(null);
  const generation = project?.activationGeneration;
  const key = JSON.stringify([generation, reviewerId, project?.acceptedRevision]);
  useEffect(() => {
    let active = true;
    const lease = captureProjectLease();
    if (generation !== undefined && reviewerId && reviews?.length) {
      void Promise.all(
        reviews.map(async (review) => {
          try {
            const evidence = await unwrap(
              commands.readPairEvidence(generation, review.reference, review.compared, null),
            );
            return [
              pairIdentity(review.reference, review.compared),
              evidence.reviewFreshness[reviewerId] ?? "unverifiable",
            ] as const;
          } catch {
            return [pairIdentity(review.reference, review.compared), "unverifiable"] as const;
          }
        }),
      ).then((entries) => {
        if (active && (!lease || isCurrentProjectLease(lease)))
          setFreshness({ key, values: Object.fromEntries(entries) });
      });
    }
    return () => {
      active = false;
    };
  }, [key, generation, reviewerId, reviews]);
  if (!reviews?.length || generation === undefined) return null;
  return (
    <Paper
      withBorder
      p="sm"
      style={{ overflowWrap: "anywhere" }}
      data-testid="saved-visit-comparisons"
    >
      <Text fw={600} data-testid="saved-pairs-heading">
        Saved visit comparisons
      </Text>
      <Stack gap="sm" mt="xs" data-testid="saved-pair-list">
        {reviews.map((review) => {
          const identity = pairIdentity(review.reference, review.compared);
          const state = freshness?.key === key ? freshness.values[identity] : undefined;
          return (
            <Group key={identity} align="start" data-testid={`saved-pair-${identity}`}>
              <Text size="sm" data-testid={`saved-pair-identities-${identity}`}>
                {endpointLabel(review.reference)} → {endpointLabel(review.compared)}
              </Text>
              <Badge data-testid={`saved-pair-choice-${identity}`}>
                {PAIR_CHOICES[review.choice]}
              </Badge>
              <Text size="sm" data-testid={`saved-pair-reason-${identity}`}>
                {review.reason}
              </Text>
              {state !== "current" && (
                <Text size="sm" c="orange" data-testid={`saved-pair-freshness-${identity}`}>
                  {state === "stale" ? "Stale" : "Freshness unavailable"}
                </Text>
              )}
              <Button
                size="compact-xs"
                variant="subtle"
                data-pair-review-launcher
                data-testid={`open-saved-pair-${identity}`}
                onClick={() =>
                  onOpen({
                    origin: "Manifest",
                    generation,
                    reviewerId,
                    historical: true,
                    reference: review.reference,
                    compared: review.compared,
                  })
                }
              >
                Open comparison
              </Button>
            </Group>
          );
        })}
      </Stack>
    </Paper>
  );
}
