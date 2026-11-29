import {
  Alert,
  Box,
  Button,
  Checkbox,
  Group,
  Modal,
  NativeSelect,
  Paper,
  Stack,
  Table,
  Text,
} from "@mantine/core";
import { NVImage, type Niivue } from "@niivue/niivue";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  Evidence_Serialize as Evidence,
  PairEvidence_Serialize as PairEvidence,
  RunEndpoint,
  RunEvidence_Serialize as RunEvidence,
} from "../../generated/bindings";
import { commands, unwrap } from "../../lib/ipc";
import { captureProjectLease, isCurrentProjectLease } from "../../lib/projectLifecycle";
import { acquiredRuns, acquiredVisits, pairIdentity } from "../../lib/visitPairReview";
import { millimeterImage, samePairGrid, visitPairDelta } from "../../lib/visitPairDelta";
import type { SubjectInfo } from "../../schemas/processingSchemas";
import { useProjectStore } from "../../stores/projectStore";
import NiftiViewer, { type CbfWindow } from "../visualization/NiftiViewer";
import VisitPairReviewEditor from "./VisitPairReviewEditor";
import type { QcSelectionDrafts } from "./QcSelectionTable";
import "../visualization/Visualization.css";
import "./VisitPairReviewDialog.css";

export interface PairReviewEntry {
  origin: "Visualization" | "Manifest";
  generation: number;
  reference: RunEndpoint;
  compared?: RunEndpoint;
  reviewerId?: string;
  historical?: boolean;
}

interface Props {
  entry: PairReviewEntry | null;
  inventory: SubjectInfo[];
  onClose: () => void;
  runDrafts?: QcSelectionDrafts;
}

export default function VisitPairReviewDialog({ entry, inventory, onClose, runDrafts }: Props) {
  const generation = useProjectStore((s) => s.project?.activationGeneration);
  const current = entry?.generation === generation ? entry : null;
  const portal = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!current || !portal.current) return;
    // WebKit can report Shift+Tab as "Unidentified", bypassing key-based traps.
    // Native inert keeps all background controls outside this modal's tab order.
    const background = Array.from(document.body.children)
      .filter((node): node is HTMLElement => node instanceof HTMLElement && node !== portal.current)
      .map((node) => ({ node, inert: node.inert }));
    background.forEach(({ node }) => {
      node.inert = true;
    });
    return () => {
      background.forEach(({ node, inert }) => {
        node.inert = inert;
      });
    };
  }, [current]);
  return (
    <Modal
      opened={!!current}
      onClose={onClose}
      title="Manifest · Compare visits"
      size="100%"
      xOffset="16px"
      yOffset="16px"
      className="visit-pair-modal"
      portalProps={{ reuseTargetNode: false, ref: portal }}
      data-testid="visit-pair-dialog"
      closeButtonProps={{
        "aria-label": "Close comparison",
        ...{ "data-testid": "close-pair-review" },
      }}
    >
      {current && (
        <PairEvidenceContent
          entry={current}
          inventory={inventory}
          onClose={onClose}
          runDrafts={runDrafts}
        />
      )}
    </Modal>
  );
}

function finiteValue(field: Evidence<number | null> | undefined): number | null {
  return typeof field?.value === "number" && Number.isFinite(field.value) ? field.value : null;
}

function numberText(value: number | null): string {
  return value === null ? "—" : String(Number(value.toFixed(2)));
}

function signed(value: number): string {
  return `${value < 0 ? "−" : value > 0 ? "+" : ""}${numberText(Math.abs(value))}`;
}

function fieldText(field: Evidence<unknown> | undefined, unit = ""): string {
  if (field?.value == null) return field?.unavailableReason ?? "Not recorded";
  const value = Array.isArray(field.value)
    ? field.value.map((item) => (typeof item === "string" ? item : JSON.stringify(item))).join(", ")
    : typeof field.value === "string"
      ? field.value
      : JSON.stringify(field.value);
  return `${value}${unit}`;
}

function PairEvidenceContent({
  entry,
  inventory,
  onClose,
  runDrafts,
}: Props & { entry: PairReviewEntry }) {
  const generation = useProjectStore((s) => s.project?.activationGeneration);
  const visits = acquiredVisits(inventory);
  const subject = inventory.find(
    (visit) =>
      visit.subjectSession === entry.reference.subjectSession ||
      visit.subjectSession === entry.compared?.subjectSession,
  )?.subject;
  const choices = visits.filter((visit) => visit.subject === subject);
  const [reference, setReference] = useState(entry.reference);
  const [compared, setCompared] = useState<RunEndpoint>(
    entry.compared ?? { subjectSession: "", run: "" },
  );
  const [evidenceRevision, setEvidenceRevision] = useState(0);
  const [measurementSource, setMeasurementSource] = useState("");
  const [limits, setLimits] = useState<CbfWindow | null>(null);
  const [showDelta, setShowDelta] = useState(false);
  const viewers = useRef<Partial<Record<"primary" | "companion" | "delta", Niivue>>>({});
  const navigation = useRef<{ world: number[]; pan: Niivue["scene"]["pan2Dxyzmm"] } | null>(null);
  const [sources, setSources] = useState<
    Partial<
      Record<
        "primary" | "companion",
        {
          key: string;
          image: NVImage;
        }
      >
    >
  >({});
  const [deltaResult, setDeltaResult] = useState<{
    key: string;
    delta?: { images: NVImage[]; readout: (world: number[]) => string };
    error?: string;
  } | null>(null);
  const key = JSON.stringify([generation, reference, compared]);
  const [result, setResult] = useState<{
    key: string;
    measurementSource: string;
    data?: PairEvidence;
    error?: string;
  } | null>(null);
  const data = result?.key === key ? result.data : undefined;
  const error = result?.key === key ? result.error : undefined;
  const measurement =
    result?.measurementSource === measurementSource ? data?.measurement : undefined;
  const measurementSources = data?.measurement.sources ?? [];
  const deltaKey = JSON.stringify([key, showDelta]);
  const delta = showDelta && deltaResult?.key === deltaKey ? deltaResult.delta : undefined;
  const deltaError = showDelta && deltaResult?.key === deltaKey ? deltaResult.error : undefined;

  const onNavigation = useCallback((viewer: Niivue) => {
    if (!Object.values(viewers.current).includes(viewer)) return;
    navigation.current = {
      world: Array.from(viewer.frac2mm(viewer.scene.crosshairPos, 0, true)).slice(0, 3),
      pan: [...viewer.scene.pan2Dxyzmm],
    };
  }, []);

  const disconnect = useCallback((pane: "primary" | "companion" | "delta") => {
    const all = viewers.current;
    Object.values(all).forEach((v) => v.broadcastTo([]));
    delete all[pane];
    const healthy = Object.values(all);
    healthy.forEach((v) =>
      v.broadcastTo(
        healthy.filter((other) => other !== v),
        { "2d": true, "3d": false },
      ),
    );
    if (pane !== "delta") setDeltaResult(null);
    if (pane !== "delta")
      setSources((previous) => {
        if (!previous[pane]) return previous;
        const next = { ...previous };
        delete next[pane];
        return next;
      });
  }, []);

  const linkViewer = useCallback((pane: "primary" | "companion" | "delta", viewer: Niivue) => {
    const all = viewers.current;
    all[pane] = viewer;
    const position = navigation.current;
    if (position) {
      viewer.scene.crosshairPos = viewer.mm2frac(position.world, 0, true);
      viewer.scene.pan2Dxyzmm = [...position.pan];
    }
    const healthy = Object.values(all);
    healthy.forEach((v) =>
      v.broadcastTo(
        healthy.filter((other) => other !== v),
        { "2d": true, "3d": false },
      ),
    );
    viewer.drawScene();
    viewer.onLocationChange(undefined);
  }, []);

  useEffect(() => {
    if (!showDelta) return;
    const lease = captureProjectLease();
    let active = true;
    const current = () => active && (!lease || isCurrentProjectLease(lease));
    const load = async () => {
      try {
        const a = sources.primary,
          b = sources.companion;
        if (!a || !b || a.key !== JSON.stringify(reference) || b.key !== JSON.stringify(compared))
          throw new Error("ΔCBF unavailable: choose two available ASL source maps.");
        const masks = await Promise.all(
          [reference, compared].map((endpoint) =>
            NVImage.loadFromUrl({
              url: `niivue://localhost/BrainMaskProcessing/${endpoint.subjectSession}/ASL_${endpoint.run}`,
              name: `BrainMaskProcessing_${endpoint.subjectSession}_ASL_${endpoint.run}.nii.gz`,
            }),
          ),
        ).catch(() => {
          throw new Error("ΔCBF unavailable: one or both exact run masks could not be read.");
        });
        if (!current()) return;
        const { difference, color } = visitPairDelta(a.image, b.image, masks[0], masks[1]);
        let background = NVImage.zerosLike(a.image, "float32");
        background.hdr!.scl_slope = 1;
        background.hdr!.scl_inter = 0;
        background.colormap = "gray";
        background.cal_min = 0;
        background.cal_max = 1;
        const readout = (world: number[]) => {
          const ijk = Array.from(difference.mm2vox(world, true));
          const dims = difference.dimsRAS!;
          if (ijk.some((v, i) => !Number.isFinite(v) || v < 0 || v >= dims[i + 1]))
            return "Outside paired coverage";
          const voxel = ijk.map(Math.round);
          if (voxel.some((v, i) => v >= dims[i + 1])) return "Outside paired coverage";
          const [x, y, z] = voxel;
          const d = difference.getValue(x, y, z);
          if (!Number.isFinite(d)) return "Outside paired coverage";
          return `${numberText(a.image.getValue(x, y, z))} → ${numberText(b.image.getValue(x, y, z))} · Δ ${signed(d)} mL/100 g/min | ${world.map((v) => v.toFixed(1)).join(", ")} mm`;
        };
        setDeltaResult({ key: deltaKey, delta: { images: [background, color], readout } });
        try {
          const anatomy = await NVImage.loadFromUrl({
            url: `niivue://localhost/rT1/${reference.subjectSession}`,
            name: `rT1_${reference.subjectSession}.nii.gz`,
            colormap: "gray",
            trustCalMinMax: false,
            cal_min: 0,
            cal_max: 0,
          });
          if (current() && samePairGrid(a.image, anatomy)) {
            background = millimeterImage(anatomy);
            setDeltaResult((previous) =>
              previous?.key === deltaKey && previous.delta
                ? { key: deltaKey, delta: { images: [background, color], readout } }
                : previous,
            );
          }
        } catch {
          // Optional anatomy never delays or invalidates the neutral-background difference.
        }
      } catch (reason) {
        if (current())
          setDeltaResult({
            key: deltaKey,
            error:
              reason instanceof Error
                ? reason.message
                : "ΔCBF unavailable: run masks could not be read.",
          });
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [showDelta, deltaKey, sources, reference, compared]);

  useEffect(() => {
    if (generation === undefined || (!reference.run && !compared.run)) return;
    const lease = captureProjectLease();
    let active = true;
    // An incomplete endpoint is sent as empty, never as a guessed run. Native
    // evidence marks that side unavailable while independently resolving the other.
    void unwrap(
      commands.readPairEvidence(generation, reference, compared, measurementSource || null),
    )
      .then((data) => {
        if (active && (!lease || isCurrentProjectLease(lease)))
          setResult({ key, measurementSource, data });
      })
      .catch((reason: unknown) => {
        if (active && (!lease || isCurrentProjectLease(lease)))
          setResult({
            key,
            measurementSource,
            error: reason instanceof Error ? reason.message : String(reason),
          });
      });
    return () => {
      active = false;
    };
  }, [generation, reference, compared, key, evidenceRevision, measurementSource]);

  const onReady = useCallback(
    (pane: "primary" | "companion", viewer: Niivue | null, endpoint: RunEndpoint) => {
      if (!viewer) {
        disconnect(pane);
        return;
      }
      const image = viewer.volumes[0];
      if (Number.isFinite(image?.cal_min) && Number.isFinite(image?.cal_max))
        setLimits((previous) => previous ?? [image.cal_min!, image.cal_max!]);
      setSources((previous) => ({ ...previous, [pane]: { key: JSON.stringify(endpoint), image } }));
      linkViewer(pane, viewer);
    },
    [disconnect, linkViewer],
  );
  const onWindowChange = useCallback((next: CbfWindow) => {
    setLimits((previous) =>
      previous?.[0] === next[0] && previous[1] === next[1] ? previous : next,
    );
  }, []);

  function selectVisit(side: "reference" | "compared", subjectSession: string) {
    const visit = choices.find((visit) => visit.subjectSession === subjectSession);
    const runs = visit ? acquiredRuns(visit) : [];
    const endpoint = { subjectSession, run: runs.length === 1 ? runs[0] : "" };
    (side === "reference" ? setReference : setCompared)(endpoint);
  }

  function selectors(side: "reference" | "compared", endpoint: RunEndpoint, opposite: RunEndpoint) {
    const label = side === "reference" ? "Reference" : "Compared";
    const visit = choices.find((visit) => visit.subjectSession === endpoint.subjectSession);
    return (
      <>
        <NativeSelect
          label={`${label} visit`}
          value={endpoint.subjectSession}
          disabled={historicalReadOnly}
          data-testid={`pair-${side}-visit`}
          onChange={(event) => selectVisit(side, event.currentTarget.value)}
        >
          <option value="">Choose visit…</option>
          {endpoint.subjectSession && !visit && (
            <option value={endpoint.subjectSession}>
              {endpoint.subjectSession} (not in current inventory)
            </option>
          )}
          {choices.map((visit) => (
            <option
              key={visit.subjectSession}
              value={visit.subjectSession}
              disabled={visit.subjectSession === opposite.subjectSession}
            >
              {visit.session}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          label={`${label} ASL run`}
          value={endpoint.run}
          data-testid={`pair-${side}-run`}
          disabled={!visit || historicalReadOnly}
          onChange={(event) =>
            (side === "reference" ? setReference : setCompared)({
              ...endpoint,
              run: event.currentTarget.value,
            })
          }
        >
          <option value="">Choose run…</option>
          {endpoint.run && (!visit || !acquiredRuns(visit).includes(endpoint.run)) && (
            <option value={endpoint.run}>ASL_{endpoint.run} (not in current inventory)</option>
          )}
          {(visit ? acquiredRuns(visit) : []).map((run) => (
            <option key={run} value={run}>
              run-{run.padStart(2, "0")}
            </option>
          ))}
        </NativeSelect>
      </>
    );
  }

  function sourcePane(
    side: "reference" | "compared",
    endpoint: RunEndpoint,
    evidence: RunEvidence | undefined,
  ) {
    const visit = choices.find((visit) => visit.subjectSession === endpoint.subjectSession);
    const complete =
      visit && acquiredRuns(visit).includes(endpoint.run) && evidence?.acquired !== false;
    const label = side === "reference" ? "Reference" : "Compared";
    return (
      <Box data-testid={`pane-${side}`} className="pair-source-pane">
        {complete ? (
          evidence && !evidence.map.value ? (
            <Paper
              withBorder
              p="sm"
              className="pair-source-placeholder"
              data-testid={`pair-${side}-unavailable`}
            >
              <Text fw={600} data-testid={`pair-${side}-identity`}>
                {label} · {endpoint.subjectSession} · ASL_{endpoint.run}
              </Text>
              <Text data-testid={`pair-${side}-map-gap`}>
                CBF map unavailable: {evidence.map.unavailableReason ?? "Not recorded"}
              </Text>
            </Paper>
          ) : (
            <NiftiViewer
              pane={side === "reference" ? "primary" : "companion"}
              modality="qCBF"
              label={label}
              cacheSelectedVolume={false}
              scan={{
                id: JSON.stringify(endpoint),
                participantId: endpoint.subjectSession,
                subject: visit.subject,
                session: visit.session,
                run: `ASL_${endpoint.run}`,
              }}
              onReady={(pane, viewer) => onReady(pane, viewer, endpoint)}
              onDisconnect={disconnect}
              onNavigation={onNavigation}
              worldMillimeters
              onWindowChange={onWindowChange}
              windowLimits={limits}
              showCrosshairReadout
            />
          )
        ) : (
          <Paper
            withBorder
            p="sm"
            className="pair-source-placeholder"
            data-testid={`pair-${side}-incomplete`}
          >
            <Text fw={600} data-testid={`pair-${side}-identity`}>
              {label}
              {endpoint.subjectSession
                ? ` · ${endpoint.subjectSession} · ASL_${endpoint.run || "—"}`
                : ""}
            </Text>
            <Text data-testid={`pair-${side}-selection-gap`}>
              {historicalReadOnly
                ? "Saved endpoint is absent from the current acquired-run inventory."
                : visit
                  ? "Choose an ASL run"
                  : "Choose a visit and an ASL run"}
            </Text>
          </Paper>
        )}
      </Box>
    );
  }

  const a = measurement ? finiteValue(data?.reference.meanGmCbf) : null;
  const b = measurement ? finiteValue(data?.compared.meanGmCbf) : null;
  const change = a !== null && b !== null ? b - a : null;
  const pldA = data?.reference.postLabelingDelay.value;
  const pldB = data?.compared.postLabelingDelay.value;
  const delay =
    typeof pldA === "number" &&
    typeof pldB === "number" &&
    Number.isFinite(pldA) &&
    Number.isFinite(pldB)
      ? (pldB - pldA) * 1000
      : null;
  const rows = [
    [
      "Post-labeling delay",
      data?.reference.postLabelingDelay,
      data?.compared.postLabelingDelay,
      " s",
    ],
    ["M0 calibration", data?.reference.m0Type, data?.compared.m0Type, ""],
    ["Scanner software", data?.reference.softwareVersions, data?.compared.softwareVersions, ""],
    ["Mean motion", data?.reference.motion, data?.compared.motion, " mm"],
    ["Coverage", data?.reference.coverage, data?.compared.coverage, "%"],
  ] as const;
  const historicalReadOnly =
    !!entry.historical &&
    !!entry.compared &&
    pairIdentity(entry.reference, entry.compared) === pairIdentity(reference, compared) &&
    ([reference, compared].some(
      (endpoint) =>
        !visits.some(
          (visit) =>
            visit.subjectSession === endpoint.subjectSession &&
            acquiredRuns(visit).includes(endpoint.run),
        ),
    ) ||
      data?.reference.acquired === false ||
      data?.compared.acquired === false);

  return (
    <Stack gap="md" data-testid="pair-review-content">
      <Text data-testid="pair-origin">
        <b>{subject ? `sub-${subject.replace(/^sub-/, "")}` : entry.reference.subjectSession}</b> ·
        Opened from {entry.origin}
      </Text>
      {historicalReadOnly && (
        <Alert color="yellow" data-testid="pair-historical-unavailable">
          A saved endpoint is no longer in the current inventory. You can view or delete the saved
          decision, but you cannot edit it.
        </Alert>
      )}
      <Box className="pair-selectors" data-testid="pair-selectors">
        {selectors("reference", reference, compared)}
        {selectors("compared", compared, reference)}
      </Box>
      <Box className="pair-workspace" data-testid="pair-workspace">
        <Stack gap="sm" data-testid="pair-images-measurement">
          <Group justify="space-between" data-testid="pair-source-controls">
            <Checkbox
              label="Show ΔCBF map"
              data-testid="show-delta"
              checked={showDelta}
              onChange={(event) => {
                setDeltaResult(null);
                setShowDelta(event.currentTarget.checked);
              }}
            />
            <Button
              variant="subtle"
              size="xs"
              data-testid="swap-visits"
              onClick={() => {
                setReference(compared);
                setCompared(reference);
              }}
            >
              Swap visits
            </Button>
          </Group>
          <Box
            className={`pair-source-panes${showDelta ? " pair-with-delta" : ""}`}
            data-testid="pair-source-panes"
          >
            {sourcePane("reference", reference, data?.reference)}
            {sourcePane("compared", compared, data?.compared)}
            {showDelta && (
              <Box className="pair-source-pane" data-testid="pane-delta">
                {delta ? (
                  <NiftiViewer
                    pane="delta"
                    modality="delta"
                    label="Difference"
                    scan={{
                      id: deltaKey,
                      participantId: reference.subjectSession,
                      subject: subject ?? "",
                      session:
                        choices.find((v) => v.subjectSession === reference.subjectSession)
                          ?.session ?? "",
                      run: `ASL_${reference.run}`,
                    }}
                    delta={delta}
                    cacheSelectedVolume={false}
                    onNavigation={onNavigation}
                    onDisconnect={disconnect}
                    onReady={(pane, viewer) => {
                      if (viewer) linkViewer(pane, viewer);
                      else {
                        disconnect(pane);
                        setDeltaResult({
                          key: deltaKey,
                          error: "ΔCBF unavailable: graphics context lost or unavailable.",
                        });
                      }
                    }}
                  />
                ) : (
                  <Paper
                    withBorder
                    p="sm"
                    className="pair-source-placeholder"
                    data-testid="delta-unavailable"
                  >
                    <Text role="status" data-testid="delta-status">
                      {deltaError ?? "Loading ΔCBF and exact run coverage…"}
                    </Text>
                  </Paper>
                )}
              </Box>
            )}
          </Box>
          <Text data-testid="pair-mean-change">
            <b>Mean gray-matter CBF (both hemispheres):</b> {numberText(a)} → {numberText(b)} mL/100
            g/min · Change:{" "}
            {change === null
              ? "—"
              : `${signed(change)} (${a === 0 ? "—" : `${signed((100 * change) / a!)}%`})`}
          </Text>
          {measurement?.unavailableReason && (
            <Text size="sm" data-testid="pair-measurement-gap">
              {measurementSources.length > 1
                ? "Choose a measurement table to calculate the change."
                : "Measurement unavailable. See Source runs and measurement."}
            </Text>
          )}
          {(measurementSources.length > 1 || measurementSource) && (
            <NativeSelect
              label="Mean gray-matter CBF table"
              data-testid="pair-measurement-table"
              value={measurementSource}
              onChange={(event) => setMeasurementSource(event.currentTarget.value)}
            >
              <option value="">Automatic</option>
              {measurementSource && !measurementSources.includes(measurementSource) && (
                <option value={measurementSource} disabled>
                  {measurementSource.split("/").pop()} (unavailable)
                </option>
              )}
              {measurementSources.map((source) => (
                <option key={source} value={source}>
                  {source.split("/").pop()}
                </option>
              ))}
            </NativeSelect>
          )}
          <details data-testid="pair-sources">
            <summary>Source runs and measurement</summary>
            <Text size="sm" data-testid="pair-measurement-source">
              {measurement?.value
                ? `${measurement.value.relativePath} · ${measurement.value.column} · ${measurement.value.units}`
                : (measurement?.unavailableReason ?? "Measurement not yet available")}
            </Text>
            {(["reference", "compared"] as const).map((side) => (
              <Box key={side} data-testid={`pair-${side}-sources`}>
                <Text fw={600} size="sm" data-testid={`pair-${side}-source-identity`}>
                  {side === "reference" ? "Reference" : "Compared"}:{" "}
                  {(side === "reference" ? reference : compared).subjectSession || "—"} · ASL run{" "}
                  {(side === "reference" ? reference : compared).run || "—"}
                </Text>
                {(
                  [
                    "map",
                    "mask",
                    "meanGmCbf",
                    "postLabelingDelay",
                    "m0Type",
                    "softwareVersions",
                    "motion",
                    "coverage",
                  ] as const
                ).map((field) =>
                  field === "meanGmCbf" && !measurement?.value ? null : (
                    <Text size="xs" key={field} data-testid={`pair-${side}-source-${field}`}>
                      {field}: {data?.[side][field].sources.join(", ") || "No source recorded"}
                      {data?.[side][field].unavailableReason
                        ? ` · ${data[side][field].unavailableReason}`
                        : ""}
                    </Text>
                  ),
                )}
              </Box>
            ))}
          </details>
        </Stack>
        <Paper withBorder p="sm" className="pair-evidence" data-testid="pair-evidence">
          <Stack gap="sm" data-testid="pair-evidence-content">
            <Text fw={600} data-testid="pair-evidence-title">
              Acquisition and QC evidence
            </Text>
            {delay !== null && delay !== 0 && (
              <Alert color="yellow" data-testid="pair-delay-change">
                Post-labeling delay is {numberText(Math.abs(delay))} ms{" "}
                {delay < 0 ? "shorter" : "longer"} in the compared run.
              </Alert>
            )}
            {error && (
              <Alert color="red" data-testid="pair-evidence-error">
                {error}
              </Alert>
            )}
            {!data && !error && (
              <Text role="status" data-testid="pair-evidence-loading">
                {reference.run || compared.run
                  ? "Loading run evidence…"
                  : "Choose a visit and an ASL run to read its evidence."}
              </Text>
            )}
            <Table data-testid="pair-evidence-table">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Recorded field</Table.Th>
                  <Table.Th>Reference</Table.Th>
                  <Table.Th>Compared</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map(([label, a, b, unit]) => (
                  <Table.Tr key={label}>
                    <Table.Th scope="row">{label}</Table.Th>
                    <Table.Td>{fieldText(a, unit)}</Table.Td>
                    <Table.Td>{fieldText(b, unit)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
            <VisitPairReviewEditor
              entry={entry}
              reference={reference}
              compared={compared}
              inventory={inventory}
              evidence={data}
              historicalReadOnly={historicalReadOnly}
              runDrafts={runDrafts}
              refreshEvidence={() => setEvidenceRevision((revision) => revision + 1)}
            />
          </Stack>
        </Paper>
      </Box>
      <Group justify="flex-end" data-testid="pair-footer">
        <Button variant="default" data-testid="back-from-pair-review" onClick={onClose}>
          Back to {entry.origin === "Manifest" ? "QC Selection" : "Visualization"}
        </Button>
      </Group>
    </Stack>
  );
}
