import { Accordion, Box, Button, Code, Group, Stack, Table, Text, Title } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { Fragment } from "react";
import { useProjectStore } from "../../stores/projectStore";
import type { SubjectInfo } from "../../schemas/processingSchemas";
import {
  deriveReviewUnits,
  originalVerdict,
  resolvedVerdict,
  useManifestStore,
} from "../../stores/manifestStore";
import { useGlobalStore } from "../../stores/globalStore";
import { showErrorNotification } from "../../lib/errorNotifications";
import {
  aggregateFailReasons,
  aggregateMeanSd,
  aggregateMotionBySubject,
  formatMeanSd,
} from "../../lib/manifestQc";
import { flattenRunDataPar, generateMethodsParagraph } from "../../lib/manifestMethods";
import {
  QC_DENOMINATOR_NOTE,
  renderHtml,
  renderMarkdown,
  sanitiseDataParForExport,
} from "../../lib/manifestExport";
import type { ManifestPayload } from "../../lib/manifestExport";
import { generateRatingsTable, selectFinalVerdict } from "../../lib/manifestCsvExport";
import { cohensKappa, fleissKappa, type KappaResult } from "../../lib/interRaterAgreement";
import AgreementSummary from "./AgreementSummary";
import PathEntryButton from "../common/PathEntryButton";
import type { DataParState } from "../../schemas/dataParSchema";
import type { ManifestVerdict } from "../../schemas/project";
import type { MetadataGroup } from "../../schemas/importSchemas";
import { summarizeAslContext } from "../../lib/bids/sidecar";
import { save } from "@tauri-apps/plugin-dialog";
import { writeTextFile } from "@tauri-apps/plugin-fs";
import "./Manifest.css";

const ARRAY_PARAM_UNIQUE_THRESHOLD = 5;
const EXPORT_FORMATS = [
  { format: "md", label: "Markdown", id: "markdown", filename: "manifest.md", extensions: ["md"] },
  { format: "html", label: "HTML", id: "html", filename: "manifest.html", extensions: ["html"] },
  {
    format: "ratings",
    label: "ratings…",
    id: "ratings",
    filename: "manifest_export.csv",
    extensions: ["csv", "tsv"],
  },
] as const;
type Reviewer = { id: string; label: string; createdAt: string };

function normaliseSubjectSession(subjectSession: string): string {
  return subjectSession.replace(/^sub-/, "");
}

function isMultiReviewerMode(
  reviewers: readonly Reviewer[] | undefined,
): reviewers is readonly Reviewer[] {
  return (reviewers?.length ?? 0) >= 2;
}

function agreementFor(
  reviewers: readonly Reviewer[],
  verdicts: Record<string, Record<string, ManifestVerdict>>,
  groupLabels: readonly string[],
  groupForSubjectSession: ReadonlyMap<string, string>,
  eligibleSubjectSessions: ReadonlySet<string>,
) {
  const statusesByReviewer = Object.fromEntries(
    reviewers.map((reviewer) => [
      reviewer.id,
      Object.fromEntries(
        Object.entries(verdicts[reviewer.id] ?? {}).map(([subjectSession, verdict]) => [
          subjectSession,
          verdict.status,
        ]),
      ),
    ]),
  ) as Record<string, Record<string, "pass" | "fail">>;
  const calculate = (selected: ReadonlySet<string>): KappaResult => {
    const input = Object.fromEntries(
      reviewers.map((reviewer) => [
        reviewer.id,
        Object.fromEntries(
          Object.entries(statusesByReviewer[reviewer.id]).filter(([subjectSession]) =>
            selected.has(subjectSession),
          ),
        ),
      ]),
    );
    return reviewers.length === 2
      ? cohensKappa(input[reviewers[0].id], input[reviewers[1].id])
      : fleissKappa(input);
  };
  const allSubjects = new Set(Object.values(statusesByReviewer).flatMap(Object.keys));
  const completeSubjects = [...allSubjects].filter((subjectSession) =>
    reviewers.every((reviewer) => statusesByReviewer[reviewer.id][subjectSession] !== undefined),
  );
  const eligibleCompleteSubjects = completeSubjects.filter((subjectSession) =>
    eligibleSubjectSessions.has(subjectSession),
  );
  const completeSet = new Set(eligibleCompleteSubjects);
  const perGroup = groupLabels.map((label) => ({
    label,
    result: calculate(
      new Set(
        eligibleCompleteSubjects.filter(
          (subjectSession) =>
            (groupForSubjectSession.get(normaliseSubjectSession(subjectSession)) ?? "Ungrouped") ===
            label,
        ),
      ),
    ),
  }));
  const disagreementCount = eligibleCompleteSubjects.filter((subjectSession) => {
    const statuses = reviewers.map((reviewer) => statusesByReviewer[reviewer.id][subjectSession]);
    return !statuses.every((status) => status === statuses[0]);
  }).length;
  return {
    numberOfReviewers: reviewers.length,
    overall: calculate(completeSet),
    perGroup,
    numberOfDisagreements: disagreementCount,
  };
}

/**
 * Formats an array parameter value for display.
 * If the array has more than ARRAY_PARAM_UNIQUE_THRESHOLD unique values,
 * it is truncated to the first ARRAY_PARAM_UNIQUE_THRESHOLD elements and
 * a summary of the remaining unique values is appended.
 */
function formatArrayParam(arr: unknown[]): string {
  const unique = new Set(arr.map(String));
  if (unique.size <= ARRAY_PARAM_UNIQUE_THRESHOLD) {
    return `[${arr.map(String).join(", ")}]`;
  }
  const shown = arr.slice(0, ARRAY_PARAM_UNIQUE_THRESHOLD).map(String);
  const remaining = unique.size - ARRAY_PARAM_UNIQUE_THRESHOLD;
  return `[${shown.join(", ")}, … (+${remaining} more unique values)]`;
}

function useBuildManifestPayload(availableSubjects: SubjectInfo[]): ManifestPayload {
  const project = useProjectStore((s) => s.project);
  const qcData = useManifestStore((s) => s.qcData);
  const qcLoaded = useManifestStore((s) => s.qcLoaded);
  const dataPar = useManifestStore((s) => s.dataPar);

  const mappingState = project?.mappingState as Record<string, unknown> | undefined;
  const metadataGroups: MetadataGroup[] = (mappingState?.metadataGroups as MetadataGroup[]) ?? [];
  const subjectRows: Array<{ id: string; subject: string; session: string; groupId: string }> =
    (mappingState?.subjectRows as Array<{
      id: string;
      subject: string;
      session: string;
      groupId: string;
    }>) ?? [];

  const executionProfiles = useGlobalStore((s) => s.settings.executionProfiles);
  const profileValidationState = useGlobalStore((s) => s.profileValidationState);
  const selectedProfileId = project?.uiState?.processing?.config?.selectedProfileId;
  const activeProfile =
    executionProfiles.find((p) => p.id === selectedProfileId) ||
    executionProfiles.find((p) => profileValidationState[p.id]?.valid);
  const exploreAslGlobalVersion = activeProfile?.exploreAslVersion;

  const reviewers = project?.uiState?.manifest?.reviewers as Reviewer[] | undefined;
  const multiReviewers = isMultiReviewerMode(reviewers) ? reviewers : undefined;
  const manifest = project?.uiState?.manifest;
  const lastRun = project?.uiState?.processing?.population?.lastRun;
  const versions = {
    exploreASL:
      lastRun?.exploreASLVersion ||
      (exploreAslGlobalVersion
        ? `${exploreAslGlobalVersion} (current profile; not recorded run)`
        : undefined),
    matlab: lastRun?.matlabVersion || undefined,
    gui:
      lastRun?.guiVersion ||
      (import.meta.env.VITE_APP_VERSION
        ? `${import.meta.env.VITE_APP_VERSION} (current GUI build; not recorded run)`
        : undefined),
  };

  const subjectSessionGroups = new Map<string, string>();
  for (const row of subjectRows) {
    const cleanSub = row.subject.replace(/^sub-/, "");
    subjectSessionGroups.set(`${cleanSub}_${row.session}`, row.groupId);
  }

  const section1Groups: ManifestPayload["metadataGroups"] = [];
  for (const group of metadataGroups) {
    const memberSs = new Set<string>();
    for (const [ss, grpId] of subjectSessionGroups) {
      if (grpId === group.id) memberSs.add(ss);
    }
    const members = availableSubjects.filter((s) => {
      const cleanSs = s.subjectSession.replace(/^sub-/, "");
      return memberSs.has(cleanSs);
    });
    const totalRuns = members.reduce((sum, s) => sum + s.aslRuns.length, 0);
    const params: Record<string, string> = {};
    for (const [key, val] of Object.entries(group.bidsParams)) {
      if (val == null || key === "id" || key === "label") continue;
      if (
        key === "LabelingDuration" &&
        (group.bidsParams as Record<string, unknown>).ArterialSpinLabelingType === "PASL"
      )
        continue;
      if (
        key === "BolusCutOffDelayTime" &&
        !(group.bidsParams as Record<string, unknown>).BolusCutOffFlag
      )
        continue;
      params[key] =
        key === "ASLContext"
          ? summarizeAslContext(val as string | undefined)
          : Array.isArray(val)
            ? formatArrayParam(val as unknown[])
            : String(val);
    }
    section1Groups.push({
      label: group.label,
      nParticipants: new Set(members.map((s) => s.subject.replace(/^sub-/, ""))).size,
      nSubjectSessions: members.length,
      nRuns: totalRuns,
      params,
    });
  }

  const groupLabelsById = new Map(metadataGroups.map((group) => [group.id, group.label]));
  const ungroupedMembers = availableSubjects.filter((s) => {
    const cleanSs = s.subjectSession.replace(/^sub-/, "");
    const groupId = subjectSessionGroups.get(cleanSs);
    return !groupId || !groupLabelsById.has(groupId);
  });
  if (ungroupedMembers.length > 0) {
    const totalRuns = ungroupedMembers.reduce((sum, s) => sum + s.aslRuns.length, 0);
    section1Groups.push({
      label: "Ungrouped",
      nParticipants: new Set(ungroupedMembers.map((s) => s.subject.replace(/^sub-/, ""))).size,
      nSubjectSessions: ungroupedMembers.length,
      nRuns: totalRuns,
      params: {},
    });
  }

  const groupForSubjectSession = new Map(
    [...subjectSessionGroups].map(([subjectSession, groupId]) => [
      normaliseSubjectSession(subjectSession),
      groupLabelsById.get(groupId) ?? "Ungrouped",
    ]),
  );
  const agreement = multiReviewers
    ? agreementFor(
        multiReviewers,
        manifest?.verdicts ?? {},
        [
          ...metadataGroups.map((group) => group.label),
          ...(ungroupedMembers.length ? ["Ungrouped"] : []),
        ],
        groupForSubjectSession,
        new Set(
          availableSubjects
            .filter(
              (subject) => !(qcLoaded && qcData != null && !(subject.subjectSession in qcData)),
            )
            .map((subject) => subject.subjectSession),
        ),
      )
    : undefined;

  const qcGroups: ManifestPayload["qcGroups"] = [];

  const qcBuckets = metadataGroups.map((group) => ({
    label: group.label,
    members: availableSubjects.filter(
      (s) => subjectSessionGroups.get(normaliseSubjectSession(s.subjectSession)) === group.id,
    ),
  }));
  if (ungroupedMembers.length > 0) {
    qcBuckets.push({ label: "Ungrouped", members: ungroupedMembers });
  }
  for (const { label, members } of qcBuckets) {
    const groupRows: Array<{
      verdict: string;
      reason?: string;
      coverage?: number | null;
      spatialCov?: number | null;
      motion?: number[];
      motionExclusionPct?: number | null;
    }> = [];
    for (const s of members) {
      const v = selectFinalVerdict(
        (reviewers ?? []).map((reviewer) => originalVerdict(manifest, reviewer.id, s)),
        resolvedVerdict(manifest, s),
      );
      if (!v) continue;

      const isNoInfo = qcLoaded && qcData != null && !(s.subjectSession in qcData);
      if (isNoInfo) continue;

      const qc = qcData?.[s.subjectSession];
      groupRows.push({
        verdict: v.status,
        reason: v.reason,
        coverage: qc?.coverage,
        spatialCov: qc?.spatialCov,
        motion: qc?.motion,
        motionExclusionPct: qc?.motionExclusionPct,
      });
    }
    if (groupRows.length === 0) continue;

    const passCount = groupRows.filter((r) => r.verdict === "pass").length;
    const failCount = groupRows.filter((r) => r.verdict === "fail").length;
    const reasonCounts = aggregateFailReasons(groupRows);
    const failReasons =
      Object.entries(reasonCounts).length > 0
        ? Object.entries(reasonCounts)
            .map(([r, c]) => `${r}: ${c}`)
            .join(", ")
        : "none";

    const coverageStats = aggregateMeanSd(groupRows, (r) => r.coverage);
    const spatialCovStats = aggregateMeanSd(groupRows, (r) => r.spatialCov);
    const motionStats = aggregateMeanSd(groupRows, (r) =>
      r.motion ? (aggregateMotionBySubject(r.motion) ?? undefined) : undefined,
    );
    const motionExclusionStats = aggregateMeanSd(groupRows, (r) => r.motionExclusionPct);

    qcGroups.push({
      label,
      passTotal: `${passCount} / ${passCount + failCount}`,
      coverage: formatMeanSd(coverageStats),
      spatialCov: formatMeanSd(spatialCovStats),
      motion: formatMeanSd(motionStats),
      motionExclusion: formatMeanSd(motionExclusionStats),
      failReasons,
      agreementRate: agreement
        ? `${Math.round((agreement.perGroup.find((entry) => entry.label === label)?.result.agreementRate ?? 0) * 100)}%`
        : undefined,
    });
  }

  // Summary excludes No Info; study-parameter group counts retain the full inventory.
  const includedSubjectSessions = availableSubjects.filter(
    (s) => !(qcLoaded && qcData != null && !(s.subjectSession in qcData)),
  );
  const nParticipants = new Set(includedSubjectSessions.map((s) => s.subject.replace(/^sub-/, "")))
    .size;
  const nGroups = metadataGroups.length + (ungroupedMembers.length > 0 ? 1 : 0);

  const pipelineParagraph = `This manifest covers ${nParticipants} unique participant${nParticipants === 1 ? "" : "s"} with ${includedSubjectSessions.length} included subject-session${includedSubjectSessions.length === 1 ? "" : "s"} across ${nGroups} group${nGroups === 1 ? "" : "s"}.`;

  const {
    paragraphs: methodsParagraphs,
    references: methodsReferences,
    disclaimer: methodsDisclaimer,
  } = generateMethodsParagraph(
    dataPar === null ? null : (flattenRunDataPar(dataPar) as DataParState),
    {
      populationRun: lastRun,
      dataSource: project?.projectMeta.dataSource,
      importCompleted: project?.uiState?.import?.completed,
    },
  );

  return {
    metadataGroups: section1Groups,
    versions,
    qcGroups,
    pipelineParagraph,
    methodsDisclaimer,
    methodsParagraphs,
    methodsReferences,
    dataPar: dataPar ?? {},
    agreement,
  };
}

export default function ManifestPreview({
  availableSubjects,
}: {
  availableSubjects: SubjectInfo[];
}) {
  const payload = useBuildManifestPayload(availableSubjects);
  const project = useProjectStore((s) => s.project);
  const reviewers = project?.uiState?.manifest?.reviewers as Reviewer[] | undefined;
  const rawVerdicts = project?.uiState?.manifest?.verdicts;
  const exportDisabled = !reviewers?.some(
    ({ id }) => Object.keys(rawVerdicts?.[id] ?? {}).length > 0,
  );
  const qcData = useManifestStore((s) => s.qcData);
  const qcLoaded = useManifestStore((s) => s.qcLoaded);
  const units = deriveReviewUnits(availableSubjects, qcData, qcLoaded);
  const hasRunRatings = reviewers?.some(({ id }) =>
    Object.values(project?.uiState.manifest?.runVerdicts?.[id] ?? {}).some(
      (runs) => Object.keys(runs).length > 0,
    ),
  );
  const ratingsDisabled =
    !reviewers?.length ||
    !units.length ||
    (exportDisabled && !hasRunRatings && units.some((unit) => unit.qcState !== "no_info"));
  const participantCount = new Set(
    availableSubjects.map((subject) => subject.subject.replace(/^sub-/, "")),
  ).size;
  const runCount = availableSubjects.reduce((total, subject) => total + subject.aslRuns.length, 0);

  const sanitisedDataPar = sanitiseDataParForExport(payload.dataPar ?? {});
  const dataParJson = JSON.stringify(sanitisedDataPar, null, 2);
  const hasDataPar = Object.keys(sanitisedDataPar).length > 0;

  async function exportToPath(path: string, format: "md" | "html" | "ratings") {
    const content =
      format === "md"
        ? renderMarkdown(payload)
        : format === "html"
          ? renderHtml(payload)
          : generateRatingsTable(
              project?.uiState.manifest,
              availableSubjects,
              units,
              path.toLowerCase().endsWith(".tsv") ? "\t" : ",",
            );
    await writeTextFile(path, content);
  }

  return (
    <Stack data-testid="manifest-preview" className="manifest-preview" gap="lg">
      <Group justify="space-between" gap="sm" data-testid="manifest-export-toolbar">
        <Text fw={600} size="sm" data-testid="manifest-export-summary">
          Preview & Export · {payload.agreement ? 5 : 4} sections
        </Text>
        <Group gap="xs" data-testid="manifest-export-actions">
          {EXPORT_FORMATS.map(({ format, label, id, filename, extensions }) => {
            const defaultPath = project?.projectMeta.rootPath
              ? `${project.projectMeta.rootPath}/${filename}`
              : "";
            const disabled = format === "ratings" ? ratingsDisabled : exportDisabled;
            const name = format === "ratings" ? "Ratings" : `${label} manifest`;

            async function handleExport(enteredPath?: string) {
              if (disabled) return;
              let path = enteredPath ?? null;
              try {
                path ??= await save({
                  defaultPath: defaultPath || filename,
                  filters: [
                    {
                      name: format === "ratings" ? "CSV / TSV" : label,
                      extensions: [...extensions],
                    },
                  ],
                });
                if (!path) return;
                await exportToPath(path, format);
                notifications.show({ color: "teal", message: `${name} saved.` });
              } catch (error) {
                const message = path
                  ? "Could not save the file. Check that the folder is writable and try again."
                  : "Could not open the save dialog. Try again or use Enter path…";
                if (enteredPath) {
                  // PathEntryButton keeps the dialog open and shows the message inline.
                  console.error("[ManifestPreview] Export failed:", error);
                  throw Object.assign(new Error(message), { cause: error });
                }
                showErrorNotification({
                  id: `manifest-export:${project?.projectMeta.id}:${format}`,
                  title: "Export failed",
                  message,
                  error,
                });
              }
            }

            return (
              <Fragment key={format}>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleExport()}
                  disabled={disabled}
                  data-testid={`export-${id}-btn`}
                >
                  Export {label}
                </Button>
                <PathEntryButton
                  title={`Save ${label} manifest`}
                  testId={`export-${id}-path`}
                  defaultPath={defaultPath}
                  extensions={extensions}
                  save
                  disabled={disabled}
                  onSelect={handleExport}
                />
              </Fragment>
            );
          })}
        </Group>
      </Group>

      <Accordion
        multiple
        defaultValue={[
          "study-parameters",
          "software-manifest",
          "qc-summary",
          ...(payload.agreement ? ["inter-rater-agreement"] : []),
          "pipeline-summary",
        ]}
        variant="separated"
        data-testid="manifest-accordion"
      >
        {/* Section 1: Study Parameters */}
        <Accordion.Item value="study-parameters" data-testid="manifest-section-study-parameters">
          <Accordion.Control data-testid="manifest-study-parameters-toggle">
            <Stack gap={2}>
              <Title order={3} size="h5">
                Study Parameters
              </Title>
              <Text component="span" size="xs" c="dimmed" data-testid="manifest-study-summary">
                {participantCount.toLocaleString()} participants ·{" "}
                {availableSubjects.length.toLocaleString()} visits · {runCount.toLocaleString()} ASL
                runs
              </Text>
            </Stack>
          </Accordion.Control>
          <Accordion.Panel>
            {payload.metadataGroups.map((g, i) => (
              <Box key={i} mt="sm">
                <Text fw={600}>{g.label}</Text>
                <Table
                  withTableBorder
                  withColumnBorders
                  striped
                  highlightOnHover
                  style={{ tableLayout: "fixed", width: "100%" }}
                >
                  <colgroup>
                    <col style={{ width: "38%" }} />
                    <col style={{ width: "62%" }} />
                  </colgroup>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Parameter</Table.Th>
                      <Table.Th>Value</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    <Table.Tr>
                      <Table.Td>N Participants</Table.Td>
                      <Table.Td data-testid={`participants-${g.label}`}>{g.nParticipants}</Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td>N Subject-Sessions</Table.Td>
                      <Table.Td data-testid={`subject-sessions-${g.label}`}>
                        {g.nSubjectSessions}
                      </Table.Td>
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td>N Total Runs</Table.Td>
                      <Table.Td>{g.nRuns}</Table.Td>
                    </Table.Tr>
                    {Object.entries(g.params).map(([k, v]) => (
                      <Table.Tr key={k}>
                        <Table.Td>{k}</Table.Td>
                        <Table.Td>{v}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Box>
            ))}
          </Accordion.Panel>
        </Accordion.Item>

        {/* Section 2: Software Manifest */}
        <Accordion.Item value="software-manifest" data-testid="manifest-section-software-manifest">
          <Accordion.Control data-testid="manifest-software-manifest-toggle">
            <Stack gap={2}>
              <Title order={3} size="h5">
                Software Manifest
              </Title>
              <Text component="span" size="xs" c="dimmed" data-testid="manifest-software-summary">
                3 software entries ·{" "}
                {hasDataPar ? "available configuration" : "configuration unavailable"}
              </Text>
            </Stack>
          </Accordion.Control>
          <Accordion.Panel>
            <Title order={5} mb="xs">
              Versions
            </Title>
            <Table
              withTableBorder
              withColumnBorders
              striped
              highlightOnHover
              style={{ tableLayout: "fixed", width: "100%" }}
            >
              <colgroup>
                <col style={{ width: "38%" }} />
                <col style={{ width: "62%" }} />
              </colgroup>
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Software</Table.Th>
                  <Table.Th>Version</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                <Table.Tr>
                  <Table.Td>ExploreASL</Table.Td>
                  <Table.Td data-testid="version-exploreasl">
                    {payload.versions.exploreASL ?? "unknown"}
                  </Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td>ExploreASL GUI</Table.Td>
                  <Table.Td data-testid="version-gui">{payload.versions.gui ?? "unknown"}</Table.Td>
                </Table.Tr>
                <Table.Tr>
                  <Table.Td>MATLAB</Table.Td>
                  <Table.Td data-testid="version-matlab">
                    {payload.versions.matlab ?? "unknown"}
                  </Table.Td>
                </Table.Tr>
              </Table.Tbody>
            </Table>

            {hasDataPar && (
              <Box mt="md">
                <Title order={5} mb="xs">
                  ExploreASL Data Parameter Configuration
                </Title>
                <Text size="sm" data-testid="datapar-evidence-note">
                  Machine-local paths are redacted. Subject selection and inclusion settings are
                  preserved.
                </Text>
                <Code block data-testid="datapar-table">
                  {dataParJson}
                </Code>
              </Box>
            )}
          </Accordion.Panel>
        </Accordion.Item>

        {/* Section 3: QC Summary */}
        <Accordion.Item value="qc-summary" data-testid="manifest-section-qc-summary">
          <Accordion.Control data-testid="manifest-qc-summary-toggle">
            <Stack gap={2}>
              <Title order={3} size="h5">
                QC Summary
              </Title>
              <Text component="span" size="xs" c="dimmed" data-testid="manifest-qc-summary">
                {payload.qcGroups.length} reviewed groups · final verdicts · No Info excluded
              </Text>
            </Stack>
          </Accordion.Control>
          <Accordion.Panel>
            <Text size="sm" data-testid="qc-denominator-note">
              {QC_DENOMINATOR_NOTE}
            </Text>
            {payload.qcGroups.map((g, i) => (
              <Box key={i} mt="sm">
                <Text fw={600}>{g.label}</Text>
                <Table
                  withTableBorder
                  withColumnBorders
                  striped
                  highlightOnHover
                  style={{ tableLayout: "fixed", width: "100%" }}
                >
                  <colgroup>
                    <col style={{ width: "38%" }} />
                    <col style={{ width: payload.agreement ? "42%" : "62%" }} />
                    {payload.agreement && <col style={{ width: "20%" }} />}
                  </colgroup>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Metric</Table.Th>
                      <Table.Th>Value</Table.Th>
                      {payload.agreement && <Table.Th>Initial Agreement Rate</Table.Th>}
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    <Table.Tr>
                      <Table.Td>Pass / Total (subject-sessions)</Table.Td>
                      <Table.Td data-testid={`pass-total-${g.label}`}>{g.passTotal}</Table.Td>
                      {payload.agreement && (
                        <Table.Td data-testid={`agreement-rate-${g.label}`}>
                          {g.agreementRate}
                        </Table.Td>
                      )}
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td>Mean ASL Coverage % (SD)</Table.Td>
                      <Table.Td data-testid={`${g.label}-coverage`}>{g.coverage}</Table.Td>
                      {payload.agreement && <Table.Td />}
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td>Mean Spatial CoV % (SD)</Table.Td>
                      <Table.Td data-testid={`${g.label}-spatialCov`}>{g.spatialCov}</Table.Td>
                      {payload.agreement && <Table.Td />}
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td>Mean Motion (mm RMS) (SD)</Table.Td>
                      <Table.Td data-testid={`${g.label}-motion`}>{g.motion}</Table.Td>
                      {payload.agreement && <Table.Td />}
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td>Mean Motion Exclusion % (SD)</Table.Td>
                      <Table.Td data-testid={`${g.label}-motionExclusion`}>
                        {g.motionExclusion}
                      </Table.Td>
                      {payload.agreement && <Table.Td />}
                    </Table.Tr>
                    <Table.Tr>
                      <Table.Td>Fail Reasons</Table.Td>
                      <Table.Td data-testid={`${g.label}-failReasons`}>{g.failReasons}</Table.Td>
                      {payload.agreement && <Table.Td />}
                    </Table.Tr>
                  </Table.Tbody>
                </Table>
              </Box>
            ))}
            {payload.qcGroups.length === 0 && (
              <Text c="dimmed">
                No QC data available. Set verdicts in Step 1 to populate this section.
              </Text>
            )}
          </Accordion.Panel>
        </Accordion.Item>

        {payload.agreement && (
          <Accordion.Item
            value="inter-rater-agreement"
            data-testid="manifest-section-inter-rater-agreement"
          >
            <Accordion.Control data-testid="manifest-inter-rater-agreement-toggle">
              <Stack gap={2}>
                <Title order={3} size="h5">
                  Inter-Rater Agreement
                </Title>
                <Text
                  component="span"
                  size="xs"
                  c="dimmed"
                  data-testid="manifest-agreement-summary"
                >
                  {payload.agreement.numberOfReviewers} reviewers ·{" "}
                  {payload.agreement.overall.n.toLocaleString()} rated visits · original ratings
                  before resolution
                </Text>
              </Stack>
            </Accordion.Control>
            <Accordion.Panel>
              <AgreementSummary
                reviewerCount={payload.agreement.numberOfReviewers}
                overall={payload.agreement.overall}
                disagreementCount={payload.agreement.numberOfDisagreements}
                perGroup={payload.agreement.perGroup}
              />
            </Accordion.Panel>
          </Accordion.Item>
        )}

        {/* Section 4: Pipeline Summary */}
        <Accordion.Item value="pipeline-summary" data-testid="manifest-section-pipeline-summary">
          <Accordion.Control data-testid="manifest-pipeline-summary-toggle">
            <Stack gap={2}>
              <Title order={3} size="h5">
                Pipeline Summary
              </Title>
              <Text component="span" size="xs" c="dimmed" data-testid="manifest-pipeline-summary">
                {payload.methodsParagraphs.length} Methods paragraphs ·{" "}
                {payload.methodsReferences.length} references
              </Text>
            </Stack>
          </Accordion.Control>
          <Accordion.Panel>
            <Text mt="sm">{payload.pipelineParagraph}</Text>
            {payload.methodsParagraphs.length > 0 && (
              <Stack mt="md" gap="sm" data-testid="manifest-methods">
                <Title order={5}>Methods</Title>
                <Text data-testid="manifest-methods-disclaimer">{payload.methodsDisclaimer}</Text>
                <Box component="details" data-testid="manifest-methods-disclosure">
                  <Box component="summary" data-testid="manifest-methods-toggle">
                    Read {payload.methodsParagraphs.length} Methods paragraphs
                  </Box>
                  <Stack mt="sm" gap="sm" data-testid="manifest-methods-paragraphs">
                    {payload.methodsParagraphs.map((paragraph, index) => (
                      <Text key={index}>{paragraph}</Text>
                    ))}
                  </Stack>
                </Box>
              </Stack>
            )}
            {payload.methodsReferences.length > 0 && (
              <Box component="details" mt="md" data-testid="manifest-references-disclosure">
                <Box component="summary" data-testid="manifest-references-toggle">
                  References · {payload.methodsReferences.length} entries
                </Box>
                <Stack mt="md" gap="xs" data-testid="manifest-references">
                  <Title order={5}>References</Title>
                  {payload.methodsReferences.map((reference, index) => (
                    <Text key={index} size="sm">
                      {reference}
                    </Text>
                  ))}
                </Stack>
              </Box>
            )}
          </Accordion.Panel>
        </Accordion.Item>
      </Accordion>
    </Stack>
  );
}
