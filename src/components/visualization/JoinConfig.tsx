import { comboboxTestIds } from "../common/comboboxTestIds";
import {
  Alert,
  Button,
  Checkbox,
  Group,
  Modal,
  Paper,
  Pill,
  Select,
  Stack,
  TagsInput,
  Text,
} from "@mantine/core";
import { IconAlertTriangle, IconUpload } from "@tabler/icons-react";
import { commands, unwrap } from "../../lib/ipc";
import type { ExternalDataInspection_Serialize as ExternalInspection } from "../../generated/bindings";
import { open } from "@tauri-apps/plugin-dialog";
import { useEffect, useRef, useState } from "react";

import { useProjectStore } from "../../stores/projectStore";
import {
  acceptedVisualizationSettings,
  externalSourcePath,
  useVisualizationStore,
  visualizationSettings,
  type ExternalSource,
} from "../../stores/visualizationStore";
import JoinDiagram from "./JoinDiagram";
import SanityChecks from "./SanityChecks";
import PathEntryButton from "../common/PathEntryButton";
import { captureProjectLease, isCurrentProjectLease } from "../../lib/projectLifecycle";
import { inspectSourcePath, resolveLogicalSource } from "../../lib/projectPaths";

const DEFAULT_NA_TOKENS = ["", "NaN", "NA", "n/a", "<NA>"];
const IDENTIFIER_COLUMNS = ["participant_id", "subject", "session", "run"];

function previewKey(
  generation: number,
  path: string,
  hash: string,
  sheet: string | null,
  delimiter: string,
) {
  return JSON.stringify([generation, path, hash, sheet, delimiter]);
}

export default function JoinConfig() {
  const joinConfig = useProjectStore((s) => visualizationSettings(s.project).joinConfig);
  const setJoinConfig = useVisualizationStore((s) => s.setJoinConfig);
  const qcbfSource = useProjectStore((s) => visualizationSettings(s.project).qcbfSource);
  const inspection = useVisualizationStore((s) => s.inspection);
  const projectRoot = useProjectStore((s) => s.project?.projectMeta.rootPath);
  const generation = useProjectStore((s) => s.project?.activationGeneration);
  const externalSourceAvailability = useVisualizationStore((s) => s.externalSourceAvailability);
  const setExternalSourceAvailability = useVisualizationStore(
    (s) => s.setExternalSourceAvailability,
  );
  const relinkMatchingExternalSource = useVisualizationStore((s) => s.relinkMatchingExternalSource);
  const relinkChangedExternalSource = useVisualizationStore((s) => s.relinkChangedExternalSource);
  const [extInspection, setExtInspection] = useState<ExternalInspection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingRelink, setPendingRelink] = useState<ExternalSource | null>(null);

  const selectionPreview = useRef<{ key: string; inspection: ExternalInspection } | null>(null);
  const savedPath = joinConfig ? externalSourcePath(joinConfig.externalSource) : "";
  const savedHash = joinConfig?.externalSource.fileHash;
  const savedSheet = joinConfig?.externalSource.sheetName ?? null;
  const savedDelimiter = joinConfig?.delimiter ?? "auto";
  const pickerPath =
    projectRoot && joinConfig?.externalSource.relativePath
      ? resolveLogicalSource(projectRoot, joinConfig.externalSource.relativePath, "dicom")
      : savedPath || undefined;

  useEffect(() => {
    if (generation === undefined || !savedPath || savedHash === undefined) return;

    let active = true;
    const lease = captureProjectLease();
    const loadExt = async () => {
      try {
        const key = previewKey(generation, savedPath, savedHash, savedSheet, savedDelimiter);
        const preview = selectionPreview.current;
        const result = await (preview?.key === key
          ? preview.inspection
          : unwrap(
              commands.inspectExternalData(generation, savedPath, savedSheet, savedDelimiter),
            ));
        if (active && (!lease || isCurrentProjectLease(lease))) {
          if (preview?.key === key && selectionPreview.current === preview) {
            selectionPreview.current = null;
          }
          setExtInspection(result);
          setExternalSourceAvailability(
            result.fileHash === savedHash
              ? { status: "available", savedPath, message: null }
              : {
                  status: "changed",
                  savedPath,
                  message:
                    "External data content changed. Relink and confirm before resetting dependent visualization setup.",
                },
          );
        }
      } catch (err) {
        if (active && (!lease || isCurrentProjectLease(lease))) {
          console.error("[JoinConfig] Failed to inspect external file:", err);
          setError(
            `Failed to inspect external file: ${err instanceof Error ? err.message : "Unknown error"}`,
          );
          setExternalSourceAvailability({
            status: "unreadable",
            savedPath,
            message:
              "The saved external visualization file is missing or unreadable. Relink it to restore joined data.",
          });
        }
      }
    };
    loadExt();
    return () => {
      active = false;
    };
  }, [generation, savedPath, savedHash, savedSheet, savedDelimiter, setExternalSourceAvailability]);

  async function handleBrowse(selectedPath?: string) {
    if (!projectRoot || generation === undefined) return;
    const lease = captureProjectLease();
    const defaultPath =
      pickerPath?.replace(/[^/\\]+$/, "").replace(/([^:])[\\/]$/, "$1") || projectRoot;

    console.log("[JoinConfig] Browsing for external file...");
    const selected =
      selectedPath ??
      (await open({
        filters: [{ name: "Data files", extensions: ["csv", "tsv", "xlsx"] }],
        multiple: false,
        defaultPath,
      }));
    if (lease && !isCurrentProjectLease(lease)) return;
    if (!selected || typeof selected !== "string") {
      console.log("[JoinConfig] File browse cancelled");
      return;
    }
    console.log("[JoinConfig] Selected file path:", selected);
    setError(null);
    try {
      console.log("[JoinConfig] Inspecting selected file:", selected);
      const path = await inspectSourcePath(projectRoot, selected);
      if (lease && !isCurrentProjectLease(lease)) return;
      if (!path.exists || !path.readable || path.isDirectory) {
        throw new Error("Selected file is missing or unreadable.");
      }
      const result = await unwrap(
        commands.inspectExternalData(
          generation,
          path.projectRelativePath ?? path.absolutePath,
          null,
          savedDelimiter,
        ),
      );
      if (lease && !isCurrentProjectLease(lease)) return;
      console.log("[JoinConfig] Selected file inspection success:", result);
      const source: ExternalSource = {
        ...(path.projectRelativePath === null
          ? { absolutePath: path.absolutePath }
          : { relativePath: path.projectRelativePath }),
        fileHash: result.fileHash,
        sheetName: result.sheetName,
      };
      const key = previewKey(
        generation,
        externalSourcePath(source),
        source.fileHash,
        source.sheetName,
        savedDelimiter,
      );
      const existing = acceptedVisualizationSettings().joinConfig;
      const previous = existing?.externalSource;
      if (
        previous &&
        externalSourcePath(previous) === externalSourcePath(source) &&
        previous.fileHash === source.fileHash &&
        previous.sheetName === source.sheetName &&
        existing?.delimiter === savedDelimiter
      ) {
        setExtInspection(result);
      } else {
        selectionPreview.current = { key, inspection: result };
      }
      if (previous && result.fileHash !== previous.fileHash) {
        setPendingRelink(source);
        return;
      }
      if (existing) {
        relinkMatchingExternalSource(source);
        return;
      }
      setJoinConfig({
        externalSource: source,
        keys: [],
        dropRightOn: true,
        naTokens: DEFAULT_NA_TOKENS,
        delimiter: "auto",
      });
    } catch (err) {
      if (lease && !isCurrentProjectLease(lease)) return;
      console.error("[JoinConfig] Failed to inspect selected file:", err);
      setError(
        `Failed to inspect external file: ${err instanceof Error ? err.message : "Unknown error"}`,
      );
    }
  }

  function handleRemoveExternal() {
    console.log("[JoinConfig] Removing external dataset join configuration");
    setJoinConfig(null);
    setExternalSourceAvailability({ status: "unconfigured", savedPath: null, message: null });
    setExtInspection(null);
    selectionPreview.current = null;
  }

  function handleAddKeyPair() {
    if (!joinConfig) return;
    setJoinConfig(
      (current) =>
        current && {
          ...current,
          keys: [...current.keys, { left: "", right: "" }],
        },
    );
  }

  function handleKeyPairChange(index: number, side: "left" | "right", value: string | null) {
    if (!joinConfig) return;
    setJoinConfig(
      (current) =>
        current && {
          ...current,
          keys: current.keys.map((key, i) => (i === index ? { ...key, [side]: value ?? "" } : key)),
        },
    );
  }

  function handleRemoveKeyPair(index: number) {
    if (!joinConfig) return;
    setJoinConfig(
      (current) =>
        current && {
          ...current,
          keys: current.keys.filter((_, i) => i !== index),
        },
    );
  }

  function handleNaTokensChange(tokens: string[]) {
    if (!joinConfig) return;
    setJoinConfig((current) => current && { ...current, naTokens: tokens });
  }

  function handleDropRightOnChange(checked: boolean) {
    if (!joinConfig) return;
    setJoinConfig((current) => current && { ...current, dropRightOn: checked });
  }

  if (!joinConfig) {
    return (
      <Stack data-testid="join-config">
        <Paper
          p="md"
          withBorder
          className="dataviz-setup-panel"
          data-testid="external-data-optional"
        >
          <Stack gap="sm">
            <Text fw={500}>External Data (optional)</Text>
            <Text c="dimmed" size="sm">
              Left-join covariates (Diagnosis, Age, etc.) onto your qCBF data.
            </Text>
            <Group data-testid="external-data-actions">
              <Button
                leftSection={<IconUpload size={16} />}
                variant="default"
                onClick={() => void handleBrowse()}
                data-testid="browse-external-btn"
              >
                Browse...
              </Button>
              <PathEntryButton
                title="Select external data file"
                testId="external-data-path"
                extensions={["csv", "tsv", "xlsx"]}
                onSelect={handleBrowse}
              />
            </Group>
            {error && <Alert color="red">{error}</Alert>}
          </Stack>
        </Paper>
      </Stack>
    );
  }

  const extColumns = extInspection?.columns?.map((c) => ({ value: c.name, label: c.name })) ?? [];
  const leftColumns = IDENTIFIER_COLUMNS.filter((col) =>
    inspection?.columns.some((c) => c.originalName === col),
  ).map((c) => ({ value: c, label: c }));

  const keyPairs = joinConfig.keys;

  return (
    <Stack data-testid="join-config-active">
      {["missing", "unreadable", "changed"].includes(externalSourceAvailability.status) && (
        <Alert
          color="yellow"
          icon={<IconAlertTriangle size={16} />}
          data-testid="external-source-warning"
        >
          <Stack gap="xs">
            <Text size="sm">{externalSourceAvailability.message}</Text>
            <Text
              size="sm"
              ff="monospace"
              className="dataviz-path"
              data-testid="external-source-path"
            >
              {externalSourceAvailability.savedPath}
            </Text>
            <Button
              variant="light"
              size="xs"
              onClick={() => void handleBrowse()}
              data-testid="external-source-relink-btn"
            >
              Relink
            </Button>
          </Stack>
        </Alert>
      )}
      {error && (
        <Alert color="red" data-testid="join-config-error">
          {error}
        </Alert>
      )}
      <Paper p="md" withBorder className="dataviz-setup-panel" data-testid="external-data-source">
        <Stack gap="sm">
          <Group justify="space-between">
            <Text fw={500}>External Data</Text>
            <Button
              variant="subtle"
              size="xs"
              onClick={handleRemoveExternal}
              data-testid="remove-external-btn"
            >
              Remove
            </Button>
          </Group>
          <Text
            c="dimmed"
            size="sm"
            ff="monospace"
            className="dataviz-path"
            data-testid="external-data-file"
          >
            {savedPath}
          </Text>
          {extInspection?.fileHash === joinConfig.externalSource.fileHash && (
            <Text size="xs" c="dimmed" data-testid="external-data-inspection">
              {extInspection.rowCount.toLocaleString()} rows · {extInspection.columns.length}{" "}
              columns
              {joinConfig.externalSource.sheetName &&
                ` · XLSX first sheet: ${joinConfig.externalSource.sheetName}`}
            </Text>
          )}
          <Group data-testid="external-data-change-actions">
            <Button
              leftSection={<IconUpload size={16} />}
              variant="default"
              size="xs"
              onClick={() => void handleBrowse()}
              data-testid="change-external-btn"
            >
              Change file...
            </Button>
            <PathEntryButton
              title="Select external data file"
              testId="external-data-path"
              defaultPath={pickerPath}
              extensions={["csv", "tsv", "xlsx"]}
              onSelect={handleBrowse}
            />
          </Group>
        </Stack>
      </Paper>

      <Modal
        opened={pendingRelink !== null}
        onClose={() => setPendingRelink(null)}
        title="External data content changed"
        data-testid="external-relink-mismatch-dialog"
        attributes={{ close: { "data-testid": "external-relink-mismatch-dialog-close" } }}
      >
        <Stack>
          <Text size="sm">
            Replacement content does not match the saved SHA-256 hash. Continuing resets join keys,
            column types, level ordering, axes, filters, and loaded chart data.
          </Text>
          <Group justify="flex-end">
            <Button
              variant="default"
              onClick={() => setPendingRelink(null)}
              data-testid="external-relink-cancel-btn"
            >
              Cancel
            </Button>
            <Button
              color="orange"
              onClick={() => {
                if (pendingRelink) {
                  relinkChangedExternalSource(pendingRelink);
                }
                setPendingRelink(null);
              }}
              data-testid="external-relink-confirm-btn"
            >
              Relink and reset setup
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Paper p="md" withBorder className="dataviz-setup-panel" data-testid="external-data-keys">
        <Stack gap="sm">
          <Text fw={500}>Join Keys</Text>
          {keyPairs.map((pair, i) => (
            <Group
              key={i}
              gap="xs"
              align="flex-end"
              className="dataviz-key-pair"
              data-testid={`key-pair-${i}`}
            >
              <Select
                label={`qCBF key ${i + 1}`}
                placeholder="column from qCBF data"
                data={leftColumns}
                value={pair.left || null}
                onChange={(val) => handleKeyPairChange(i, "left", val)}
                searchable
                {...comboboxTestIds(`key-pair-${i}-left`)}
              />
              <Text pb={6} aria-hidden>
                ↔
              </Text>
              <Select
                label={`External key ${i + 1}`}
                placeholder="column from external data"
                data={extColumns}
                value={pair.right || null}
                onChange={(val) => handleKeyPairChange(i, "right", val)}
                searchable
                {...comboboxTestIds(`key-pair-${i}-right`)}
              />
              <Button
                variant="subtle"
                size="xs"
                onClick={() => handleRemoveKeyPair(i)}
                aria-label={`Remove key pair ${i + 1}`}
                data-testid={`key-pair-${i}-remove`}
              >
                Remove
              </Button>
            </Group>
          ))}
          <Button
            variant="default"
            size="xs"
            onClick={handleAddKeyPair}
            data-testid="add-key-pair-btn"
          >
            Add key pair
          </Button>
          <Text size="xs" c="dimmed" data-testid="join-readiness-help">
            Empty or incomplete keys keep current data on Next. Complete keys execute the left join.
            Sanity-check warnings are advisory, not progression gates.
          </Text>
        </Stack>
      </Paper>

      <Paper p="md" withBorder className="dataviz-setup-panel" data-testid="external-data-options">
        <Stack gap="sm">
          <Text fw={500}>Options</Text>
          <Checkbox
            label="Drop join-key columns from external data (recommended)"
            checked={joinConfig.dropRightOn}
            onChange={(e) => handleDropRightOnChange(e.currentTarget.checked)}
            data-testid="drop-right-on-toggle"
          />
          <Text fw={500} size="sm">
            CSV Delimiter
          </Text>
          <Select
            aria-label="CSV delimiter"
            data={[
              { value: "auto", label: "Auto-detect" },
              { value: ",", label: "Comma (,)" },
              { value: ";", label: "Semicolon (;)" },
              { value: "\t", label: "Tab (\\t)" },
            ]}
            value={joinConfig.delimiter}
            onChange={(value) =>
              setJoinConfig((current) => current && { ...current, delimiter: value ?? "auto" })
            }
            {...comboboxTestIds("delimiter-select")}
          />
          <Text fw={500} size="sm">
            Missing values
          </Text>
          <TagsInput
            label="NA tokens"
            description="Values treated as missing in the external file"
            value={joinConfig.naTokens}
            onChange={handleNaTokensChange}
            {...comboboxTestIds("na-tokens-input")}
            renderPill={({ option, onRemove, disabled }) => (
              <Pill
                withRemoveButton
                onRemove={onRemove}
                disabled={disabled}
                attributes={{ remove: { "data-testid": `na-tokens-input-remove-${option.value}` } }}
              >
                {option.label}
              </Pill>
            )}
          />
          {joinConfig.naTokens.length === 0 && (
            <Alert color="yellow" data-testid="no-na-tokens-warning">
              No NA tokens specified — all values treated as present.
            </Alert>
          )}
        </Stack>
      </Paper>

      {keyPairs.some((p) => p.left && p.right) && inspection && extInspection?.columns && (
        <>
          <JoinDiagram
            qcbfFileName={qcbfSource?.relativePath ?? ""}
            qcbfRowCount={inspection.qcbfRowCount ?? inspection.rowCount}
            qcbfColumns={inspection.columns
              .filter((c) => c.source === "qcbf")
              .map((c) => ({ name: c.originalName, isIdentifier: c.isIdentifier }))}
            extFilePath={savedPath}
            extRowCount={extInspection.rowCount ?? 0}
            extColumns={extInspection.columns}
            keyPairs={
              keyPairs.filter((p) => p.left && p.right) as { left: string; right: string }[]
            }
          />
          <SanityChecks
            qcbfRelativePath={qcbfSource?.relativePath ?? ""}
            externalPath={savedPath}
            keys={keyPairs.filter((p) => p.left && p.right) as { left: string; right: string }[]}
            naTokens={joinConfig.naTokens}
            sheetName={joinConfig.externalSource.sheetName}
            delimiter={joinConfig.delimiter}
            qcbfRowCount={inspection.qcbfRowCount ?? inspection.rowCount}
          />
        </>
      )}
    </Stack>
  );
}
