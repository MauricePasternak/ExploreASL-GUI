import {
  Alert,
  Button,
  Checkbox,
  Group,
  Modal,
  Pagination,
  Paper,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useMemo, useState } from "react";
import {
  commitBidsProjectMutations,
  preflightBidsSetupRepair,
  SetupCommandErrorSchema,
  type SetupPlan,
} from "../../lib/bids/setup";
import {
  captureProjectLease,
  isCurrentProjectLease,
  registerProjectTask,
  type ProjectLease,
} from "../../lib/projectLifecycle";
import { bidsValidationDisabledReason, useImportStore } from "../../stores/importStore";
import { useProcessingStore } from "../../stores/processingStore";
import { useProjectStore } from "../../stores/projectStore";

export default function BidsValidationPanel() {
  const validation = useImportStore((s) => s.bidsValidation);
  const runValidation = useImportStore((s) => s.runBidsValidation);
  const project = useProjectStore((s) => s.project);
  // Admission remains in the shared action/native boundary. Subscribe to its
  // inputs so the presentation follows scientific work starting or settling.
  useImportStore((s) => s.importPhase);
  useImportStore((s) => s.confirmationRequired);
  useProcessingStore((s) => s.processingPhase);
  useProcessingStore((s) => s.availableAction);
  const disabledReason = bidsValidationDisabledReason();
  const initialView = { requestId: validation.requestId, page: 1, errorsOnly: false };
  const [view, setView] = useState(initialView);
  const { page, errorsOnly } = view.requestId === validation.requestId ? view : initialView;
  const [repair, setRepair] = useState<{
    lease: ProjectLease;
    generation: number;
    plan: SetupPlan | null;
    busy: boolean;
    error: string | null;
  } | null>(null);
  const currentRepair =
    repair &&
    isCurrentProjectLease(repair.lease) &&
    project?.activationGeneration === repair.generation
      ? repair
      : null;
  const report = validation.report;
  const findings = useMemo(() => {
    if (!report) return [];
    const issues = report.issues.issues;
    if (!report.errorCount || !report.warningCount) return issues;
    const errors = issues.filter((issue) => issue.severity === "error");
    return errorsOnly
      ? errors
      : errors.concat(issues.filter((issue) => issue.severity === "warning"));
  }, [report, errorsOnly]);
  const pageCount = Math.max(1, Math.ceil(findings.length / 50));
  const currentPage = Math.min(page, pageCount);
  const running = validation.status === "running";
  const canRepair =
    project?.projectMeta.dataSource === "bids" &&
    report?.datasetTarget === "." &&
    report.issues.issues.some(
      (issue) => issue.code === "NOT_INCLUDED" && issue.location === "/project.easl.bak",
    );
  const wrapped = { whiteSpace: "pre-wrap", overflowWrap: "anywhere" } as const;

  async function handleRepair(confirm: boolean) {
    const lease = confirm ? currentRepair?.lease : captureProjectLease();
    const generation = confirm ? currentRepair?.generation : project?.activationGeneration;
    const plan = confirm ? currentRepair?.plan : null;
    if (
      !lease ||
      generation === undefined ||
      !canRepair ||
      currentRepair?.busy ||
      useImportStore.getState().bidsValidation.status === "running" ||
      bidsValidationDisabledReason() ||
      (confirm && (!plan || plan.conflicts.length > 0))
    )
      return;
    const current = () => {
      const active = useProjectStore.getState().project;
      return (
        isCurrentProjectLease(lease) &&
        active?.activationGeneration === generation &&
        active.projectMeta.dataSource === "bids" &&
        active.projectMeta.id === lease.projectId &&
        active.projectMeta.rootPath === lease.rootPath
      );
    };
    if (!current()) return;
    setRepair({ lease, generation, plan: plan ?? null, busy: true, error: null });
    try {
      await registerProjectTask(async () => {
        if (
          !current() ||
          bidsValidationDisabledReason() ||
          useImportStore.getState().bidsValidation.status === "running"
        )
          return;
        if (confirm && plan) {
          await commitBidsProjectMutations(plan.planId);
          if (!current()) return;
          setRepair(null);
          await runValidation();
        } else {
          const reviewed = await preflightBidsSetupRepair(lease.rootPath);
          if (!current()) return;
          setRepair({ lease, generation, plan: reviewed, busy: false, error: null });
        }
      });
    } catch (error) {
      if (!current()) return;
      const parsed = SetupCommandErrorSchema.safeParse(error);
      setRepair({
        lease,
        generation,
        plan: null,
        busy: false,
        error: parsed.success
          ? [parsed.data.message, parsed.data.details].filter(Boolean).join("\n")
          : "Ignore-file repair could not complete. Review a fresh plan and try again.",
      });
    } finally {
      if (current()) setRepair((value) => value && { ...value, busy: false });
    }
  }

  return (
    <Paper withBorder p="md" style={{ minWidth: 0 }} data-testid="bids-validation-panel">
      <Stack gap="sm" data-testid="bids-validation-content">
        <Group justify="space-between" data-testid="bids-validation-heading">
          <Title order={3} size="h4" data-testid="bids-validation-title">
            BIDS validation
          </Title>
          <Button
            onClick={() => void runValidation()}
            disabled={running || Boolean(disabledReason) || currentRepair !== null}
            aria-describedby={disabledReason ? "bids-validation-disabled" : undefined}
            data-testid="bids-validation-run"
          >
            {validation.status === "idle" ? "Run validation" : "Run validation again"}
          </Button>
        </Group>
        <Text size="sm" c="dimmed" data-testid="bids-validation-advisory">
          Advisory check using a beta Rust validator with incomplete parity with the official BIDS
          validator. Findings do not determine ExploreASL readiness or change import, confirmation,
          or processing rules. Results reflect this check, not later file changes.
        </Text>
        {disabledReason && (
          <Text id="bids-validation-disabled" size="sm" data-testid="bids-validation-disabled">
            {disabledReason}
          </Text>
        )}
        {canRepair && (
          <Button
            variant="light"
            onClick={() => void handleRepair(false)}
            disabled={running || Boolean(disabledReason) || currentRepair !== null}
            data-testid="bids-ignore-repair-open"
          >
            Review ignore-file repair
          </Button>
        )}
        <Modal
          opened={currentRepair !== null}
          onClose={() => {
            if (!currentRepair?.busy) setRepair(null);
          }}
          title="Review ignore-file repair"
          closeOnClickOutside={!currentRepair?.busy}
          closeOnEscape={!currentRepair?.busy}
          withCloseButton={!currentRepair?.busy}
          size="lg"
          data-testid="bids-ignore-repair-review"
          attributes={{ close: { "data-testid": "bids-ignore-repair-close" } }}
        >
          <Stack gap="sm" data-testid="bids-ignore-repair-content">
            <Text size="sm" style={wrapped} data-testid="bids-ignore-repair-root">
              {currentRepair?.plan?.rootPath ?? currentRepair?.lease.rootPath}
            </Text>
            {currentRepair?.busy && (
              <Text role="status" data-testid="bids-ignore-repair-busy">
                Working…
              </Text>
            )}
            {currentRepair?.error && (
              <Alert color="red" style={wrapped} data-testid="bids-ignore-repair-error">
                {currentRepair.error}
              </Alert>
            )}
            {currentRepair?.plan?.operations.map((operation) => (
              <Paper
                key={operation.path}
                withBorder
                p="sm"
                data-testid="bids-ignore-repair-operation"
              >
                <Text size="sm" data-testid="bids-ignore-repair-path">
                  {operation.operation}: {operation.path}
                </Text>
                {operation.textPreview != null && (
                  <Text
                    size="xs"
                    ff="monospace"
                    style={wrapped}
                    data-testid="bids-ignore-repair-preview"
                  >
                    {operation.textPreview}
                  </Text>
                )}
              </Paper>
            ))}
            {currentRepair?.plan?.warnings.map((warning, index) => (
              <Text key={index} c="orange" style={wrapped} data-testid="bids-ignore-repair-warning">
                {warning}
              </Text>
            ))}
            {currentRepair?.plan?.conflicts.map((conflict, index) => (
              <Text key={index} c="red" style={wrapped} data-testid="bids-ignore-repair-conflict">
                {conflict}
              </Text>
            ))}
            {currentRepair?.plan?.temporaryArtifacts.map((artifact, index) => (
              <Text key={index} size="xs" style={wrapped} data-testid="bids-ignore-repair-artifact">
                {artifact}
              </Text>
            ))}
            <Text size="sm" data-testid="bids-ignore-repair-preservation">
              Existing entries and rawdata/README.md are preserved. Only confirmation applies the
              reviewed changes.
            </Text>
            {disabledReason && (
              <Text data-testid="bids-ignore-repair-disabled">{disabledReason}</Text>
            )}
            <Group justify="flex-end" data-testid="bids-ignore-repair-actions">
              <Button
                variant="default"
                onClick={() => setRepair(null)}
                disabled={currentRepair?.busy}
                data-testid="bids-ignore-repair-cancel"
              >
                Cancel repair
              </Button>
              <Button
                onClick={() => void handleRepair(true)}
                disabled={
                  !currentRepair?.plan ||
                  currentRepair.busy ||
                  running ||
                  Boolean(disabledReason) ||
                  currentRepair.plan.conflicts.length > 0
                }
                data-testid="bids-ignore-repair-confirm"
              >
                Confirm repair
              </Button>
            </Group>
          </Stack>
        </Modal>
        {validation.status === "idle" && (
          <Text size="sm" data-testid="bids-validation-status">
            Validation has not run in this session.
          </Text>
        )}
        {running && (
          <Text role="status" size="sm" data-testid="bids-validation-status">
            Running BIDS validation…
          </Text>
        )}
        {validation.status === "error" && (
          <Alert
            color="red"
            title="Validation could not complete"
            data-testid="bids-validation-error"
          >
            <Text size="sm" style={wrapped} data-testid="bids-validation-error-message">
              {validation.error?.message}
            </Text>
            {validation.error?.details && (
              <Text size="sm" style={wrapped} data-testid="bids-validation-error-details">
                {validation.error.details}
              </Text>
            )}
          </Alert>
        )}
        {validation.status === "complete" && report && (
          <>
            <Group justify="space-between" data-testid="bids-validation-summary">
              <Text fw={600} data-testid="bids-validation-counts">
                {report.errorCount} {report.errorCount === 1 ? "error" : "errors"} ·{" "}
                {report.warningCount} {report.warningCount === 1 ? "warning" : "warnings"}
              </Text>
              {report.errorCount > 0 && report.warningCount > 0 && (
                <Checkbox
                  label="Errors only"
                  checked={errorsOnly}
                  onChange={(event) =>
                    setView({ ...initialView, errorsOnly: event.currentTarget.checked })
                  }
                  data-testid="bids-validation-errors-only"
                />
              )}
            </Group>
            <Text size="xs" c="dimmed" style={wrapped} data-testid="bids-validation-identity">
              bids-validator-rs {report.validatorVersion} · fork revision {report.validatorRevision}
              {"\n"}Schema {report.schemaVersion} · BIDS {report.bidsVersion} · dataset target{" "}
              {report.datasetTarget}
            </Text>
            <Text size="xs" c="dimmed" data-testid="bids-validation-path-note">
              Locations are dataset-relative, including those beginning with “/”; they are not
              filesystem links.
            </Text>
            {findings.length === 0 ? (
              <Text size="sm" data-testid="bids-validation-empty">
                No issues reported
              </Text>
            ) : (
              <>
                <Stack gap="xs" data-testid="bids-validation-findings">
                  {findings.slice((currentPage - 1) * 50, currentPage * 50).map((issue, index) => (
                    <Paper
                      key={`${currentPage}-${index}`}
                      withBorder
                      p="sm"
                      style={wrapped}
                      data-testid="bids-validation-finding"
                    >
                      <Text fw={600} size="sm" data-testid="bids-validation-code">
                        {issue.severity === "error" ? "Error" : "Warning"} · {issue.code}
                        {issue.subCode ? ` · ${issue.subCode}` : ""}
                      </Text>
                      {report.issues.codeMessages[issue.code] && (
                        <Text size="sm" data-testid="bids-validation-explanation">
                          {report.issues.codeMessages[issue.code]}
                        </Text>
                      )}
                      {issue.issueMessage && (
                        <Text size="sm" data-testid="bids-validation-context">
                          {issue.issueMessage}
                        </Text>
                      )}
                      {issue.location != null && (
                        <Text size="xs" ff="monospace" data-testid="bids-validation-location">
                          {issue.location}
                        </Text>
                      )}
                      {issue.line != null && (
                        <Text size="xs" data-testid="bids-validation-line">
                          Line {issue.line}
                        </Text>
                      )}
                      {issue.rule && (
                        <Text size="xs" data-testid="bids-validation-rule">
                          Rule: {issue.rule}
                        </Text>
                      )}
                      {issue.affects?.length ? (
                        <Text size="xs" ff="monospace" data-testid="bids-validation-affects">
                          Affected paths:{"\n"}
                          {issue.affects.join("\n")}
                        </Text>
                      ) : null}
                    </Paper>
                  ))}
                </Stack>
                <Group justify="space-between" data-testid="bids-validation-navigation">
                  <Text size="xs" data-testid="bids-validation-range">
                    {(currentPage - 1) * 50 + 1}–{Math.min(currentPage * 50, findings.length)} of{" "}
                    {findings.length} {findings.length === 1 ? "finding" : "findings"} · 50 per page
                  </Text>
                  <Pagination
                    total={pageCount}
                    value={currentPage}
                    onChange={(page) =>
                      setView({ requestId: validation.requestId, page, errorsOnly })
                    }
                    size="sm"
                    getControlProps={(control) => ({
                      "aria-label": `${control} validation page`,
                      "data-testid": `bids-validation-page-${control}`,
                    })}
                    getItemProps={(item) => ({
                      "aria-label": `Validation page ${item}`,
                      "data-testid": `bids-validation-page-${item}`,
                    })}
                    data-testid="bids-validation-pages"
                  />
                </Group>
              </>
            )}
          </>
        )}
      </Stack>
    </Paper>
  );
}
