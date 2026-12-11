import { Alert, Button, NativeSelect, Stack, Text, Textarea } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import type { PairChoice, PairEvidence_Serialize, RunEndpoint } from "../../generated/bindings";
import { readAllSubjectQcOutputs, type SubjectQcOutputs } from "../../lib/manifestQc";
import { captureProjectLease, isCurrentProjectLease } from "../../lib/projectLifecycle";
import {
  acquiredVisits,
  acquiredRuns,
  endpointLabel,
  matchesPair,
  PAIR_CHOICES,
  pairIdentity,
} from "../../lib/visitPairReview";
import type { SubjectInfo } from "../../schemas/processingSchemas";
import {
  canAccessPhase,
  MANIFEST_FAIL_REASONS,
  type ManifestFailReason,
} from "../../schemas/project";
import { FAIL_REASON_LABELS } from "../../schemas/manifestSchemas";
import { isActiveRunPhase } from "../../lib/runActivity";
import { deriveReviewUnits, originalVerdict, reviewUnitKey } from "../../stores/manifestStore";
import { useProcessingStore } from "../../stores/processingStore";
import { useProjectStore } from "../../stores/projectStore";
import type { QcSelectionDrafts } from "./QcSelectionTable";
import type { PairReviewEntry } from "./VisitPairReviewDialog";

interface Props {
  entry: PairReviewEntry;
  reference: RunEndpoint;
  compared: RunEndpoint;
  inventory: SubjectInfo[];
  evidence?: PairEvidence_Serialize;
  historicalReadOnly: boolean;
  runDrafts?: QcSelectionDrafts;
  refreshEvidence: () => void;
}

export default function VisitPairReviewEditor(props: Props) {
  const project = useProjectStore((s) => s.project);
  const reviewers = project?.uiState.manifest.reviewers ?? [];
  const [selectedReviewer, setSelectedReviewer] = useState(
    props.entry.reviewerId ?? (reviewers.length === 1 ? reviewers[0].id : ""),
  );
  const reviewer = reviewers.find(({ id }) => id === selectedReviewer);
  const [target, setTarget] = useState("pair");
  const endpoint = target === "reference" ? props.reference : props.compared;
  const scope =
    target === "pair"
      ? pairIdentity(props.reference, props.compared)
      : reviewUnitKey(endpoint.subjectSession, endpoint.run);
  return (
    <Stack gap="sm" data-testid="pair-review-editor">
      {props.entry.reviewerId || reviewers.length === 1 ? (
        <Text data-testid="pair-fixed-reviewer">
          Reviewer: {reviewer?.label ?? "No longer registered"}
        </Text>
      ) : (
        <NativeSelect
          label="Record decision as"
          data-testid="pair-reviewer"
          value={reviewer?.id ?? ""}
          onChange={(event) => setSelectedReviewer(event.currentTarget.value)}
          data={[
            { value: "", label: "Choose reviewer…" },
            ...reviewers.map(({ id, label }) => ({ value: id, label })),
          ]}
        />
      )}
      {!reviewer ? (
        <Text size="sm" data-testid="pair-inspection-only">
          Choose a reviewer to view or record decisions. Evidence inspection needs no reviewer.
        </Text>
      ) : (
        <>
          <NativeSelect
            label="Review target"
            data-testid="pair-review-target"
            value={target}
            onChange={(event) => setTarget(event.currentTarget.value)}
            data={[
              { value: "pair", label: "Visit pair" },
              { value: "reference", label: "Reference ASL run" },
              { value: "compared", label: "Compared ASL run" },
            ]}
          />
          <DecisionForm
            key={JSON.stringify([
              project?.activationGeneration,
              reviewer.id,
              target === "pair" ? "pair" : "run",
              scope,
            ])}
            {...props}
            reviewerId={reviewer.id}
            reviewerLabel={reviewer.label}
            target={target}
          />
        </>
      )}
    </Stack>
  );
}

function DecisionForm({
  entry,
  reference,
  compared,
  inventory,
  evidence,
  historicalReadOnly,
  runDrafts,
  refreshEvidence,
  reviewerId,
  reviewerLabel,
  target,
}: Props & { reviewerId: string; reviewerLabel: string; target: string }) {
  const project = useProjectStore((s) => s.project);
  const processingPhase = useProcessingStore((s) => s.processingPhase);
  const manifest = project?.uiState.manifest;
  const pair = target === "pair";
  const endpoint = target === "reference" ? reference : compared;
  const saved = manifest?.pairReviews?.[reviewerId]?.find((review) =>
    matchesPair(review, reference, compared),
  );
  const verdict = originalVerdict(manifest, reviewerId, endpoint);
  const [choice, setChoice] = useState(
    pair ? (saved?.choice ?? "") : (verdict?.status ?? "neutral"),
  );
  const [reason, setReason] = useState(
    (pair ? saved?.reason : verdict?.status === "fail" ? verdict.reason : undefined) ?? "",
  );
  const [notes, setNotes] = useState(verdict?.notes ?? "");
  const [authored, setAuthored] = useState({
    reference: saved?.reference ?? reference,
    compared: saved?.compared ?? compared,
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [accepted, setAccepted] = useState(false);
  const live = useRef(false);
  const rejectedEdit = useRef<Promise<void> | null>(null);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      if (rejectedEdit.current)
        useProjectStore.getState().discardRejectedEdit(rejectedEdit.current);
    };
  }, []);
  const [qc, setQc] = useState<{
    key: string;
    data: Record<string, SubjectQcOutputs> | null;
  } | null>(null);
  const qcKey = JSON.stringify([
    entry.generation,
    reference.subjectSession,
    compared.subjectSession,
  ]);
  const root = project?.projectMeta.rootPath;
  useEffect(() => {
    let active = true;
    const lease = captureProjectLease();
    if (root)
      void readAllSubjectQcOutputs(
        root,
        [reference.subjectSession, compared.subjectSession].filter(Boolean),
      ).then((data) => {
        if (active && (!lease || isCurrentProjectLease(lease))) setQc({ key: qcKey, data });
      });
    return () => {
      active = false;
    };
  }, [root, qcKey, reference.subjectSession, compared.subjectSession]);
  const units = deriveReviewUnits(inventory, qc?.key === qcKey ? qc.data : null, qc?.key === qcKey);
  const runUnit = units.find(
    (unit) => unit.subjectSession === endpoint.subjectSession && unit.run === endpoint.run,
  );
  const currentVisits = acquiredVisits(inventory);
  const complete =
    evidence?.reference.acquired !== false &&
    evidence?.compared.acquired !== false &&
    [reference, compared].every((side) =>
      currentVisits.some(
        (visit) =>
          visit.subjectSession === side.subjectSession && acquiredRuns(visit).includes(side.run),
      ),
    ) &&
    currentVisits.some(
      (a) =>
        a.subjectSession === reference.subjectSession &&
        currentVisits.some(
          (b) =>
            b.subjectSession === compared.subjectSession &&
            a.subject === b.subject &&
            a.session !== b.session,
        ),
    );
  const currentRun =
    (target === "reference" ? evidence?.reference.acquired : evidence?.compared.acquired) !==
      false &&
    currentVisits.some(
      (visit) =>
        visit.subjectSession === endpoint.subjectSession &&
        acquiredRuns(visit).includes(endpoint.run),
    );
  const runKey = reviewUnitKey(endpoint.subjectSession, endpoint.run);
  const awaitingDraft =
    !!runDrafts?.pendingFails.get(reviewerId)?.has(runKey) ||
    !!runDrafts?.notes.get(reviewerId)?.has(runKey);
  const guard =
    !project || !canAccessPhase(project, "manifest") || isActiveRunPhase(processingPhase);
  const blocked = guard
    ? "Manifest editing is unavailable while project access or processing guards apply."
    : historicalReadOnly || (pair && !complete)
      ? "Editing requires two current acquired runs in different visits of one subject."
      : !pair && !currentRun
        ? "Choose a current acquired ASL run."
        : !pair && awaitingDraft
          ? "This run has a pending Manifest draft. Return to QC Selection to finish or cancel it first."
          : !pair && qc?.key !== qcKey
            ? "Loading visit QC eligibility…"
            : !pair && runUnit?.qcState === "no_info"
              ? "No Info: this run is read-only under its visit's QC eligibility."
              : !pair && !runUnit
                ? "This run is not in the current review inventory."
                : "";
  const freshness = saved ? evidence?.reviewFreshness[reviewerId] : undefined;
  const valid = pair
    ? choice in PAIR_CHOICES && reason.trim().length > 0 && Array.from(reason.trim()).length <= 500
    : ["neutral", "pass", "fail"].includes(choice) &&
      (choice !== "fail" || MANIFEST_FAIL_REASONS.includes(reason as ManifestFailReason)) &&
      Array.from(notes).length <= 500;
  const unchanged = !!saved && choice === saved.choice && reason.trim() === saved.reason;
  const noteDirection = saved?.reason === reason.trim() ? saved : authored;

  async function submit(action: "save" | "reaffirm" | "delete" = "save") {
    const deleting = action === "delete";
    const reaffirm = action === "reaffirm";
    if (pending || (deleting ? guard || !pair || !saved : blocked || !valid)) return;
    if (deleting && !window.confirm(`Delete the saved pair decision for ${reviewerLabel}?`)) return;
    const lease = captureProjectLease();
    setPending(true);
    setError("");
    setAccepted(false);
    let operation: Promise<void> | undefined;
    try {
      if (deleting) {
        operation = useProjectStore.getState().removePairReview(reviewerId, reference, compared);
      } else if (pair) {
        const completion = (side: RunEndpoint) =>
          evidence?.reference.endpoint.subjectSession === side.subjectSession &&
          evidence.reference.endpoint.run === side.run
            ? evidence.reference.completion
            : evidence?.compared.completion;
        if (
          reaffirm &&
          (!evidence || !completion(noteDirection.reference) || !completion(noteDirection.compared))
        )
          throw new Error("Refresh processing evidence before reaffirming.");
        operation = useProjectStore.getState().savePairReview(
          reviewerId,
          {
            reference: noteDirection.reference,
            compared: noteDirection.compared,
            choice: choice as PairChoice,
            reason: reason.trim(),
            referenceCompletion: completion(noteDirection.reference) ?? {
              structural: null,
              asl: null,
            },
            comparedCompletion: completion(noteDirection.compared) ?? {
              structural: null,
              asl: null,
            },
          },
          reaffirm,
        );
      } else if (choice === "neutral") {
        operation = useProjectStore
          .getState()
          .removeManifestVerdict(endpoint.subjectSession, reviewerId, endpoint.run);
      } else {
        operation = useProjectStore.getState().setManifestVerdict(
          endpoint.subjectSession,
          choice as "pass" | "fail",
          {
            ...(choice === "fail" ? { reason: reason as ManifestFailReason } : {}),
            ...(notes ? { notes } : {}),
          },
          reviewerId,
          endpoint.run,
        );
      }
      await operation;
      rejectedEdit.current = null;
      if (live.current && (!lease || isCurrentProjectLease(lease))) {
        if (deleting) {
          setChoice("");
          setReason("");
        }
        setAccepted(true);
        refreshEvidence();
      }
    } catch (error) {
      if (operation && (!lease || isCurrentProjectLease(lease))) {
        if (live.current) rejectedEdit.current = operation;
        else useProjectStore.getState().discardRejectedEdit(operation);
      }
      if (live.current && (!lease || isCurrentProjectLease(lease))) {
        setError(error instanceof Error ? error.message : String(error));
        refreshEvidence();
      }
    } finally {
      if (live.current && (!lease || isCurrentProjectLease(lease))) setPending(false);
    }
  }

  return (
    <Stack gap="sm" data-testid="pair-decision-form">
      {[reference, compared].map((side, index) => {
        const visit = originalVerdict(manifest, reviewerId, {
          subjectSession: side.subjectSession,
        });
        const unit = units.find((unit) => unit.subjectSession === side.subjectSession && !unit.run);
        return (
          <Text key={index} size="sm" data-testid={`pair-visit-qc-${index}`}>
            {index ? "Compared" : "Reference"} visit QC:{" "}
            {unit?.qcState === "no_info" ? "No Info" : (visit?.status ?? "Neutral")}
          </Text>
        );
      })}
      {pair && (saved || reason) && (
        <Text data-testid="pair-note-direction">
          Note direction: {endpointLabel(noteDirection.reference)} →{" "}
          {endpointLabel(noteDirection.compared)}
        </Text>
      )}
      {pair && saved && (
        <Text role="status" data-testid="pair-freshness">
          {freshness === "stale"
            ? "Stale"
            : freshness === "current"
              ? "Current processing evidence"
              : "Freshness unavailable"}
        </Text>
      )}
      {!pair && <Text data-testid="pair-run-identity">{endpointLabel(endpoint)}</Text>}
      {blocked && (
        <Alert color="yellow" data-testid="pair-write-unavailable">
          {blocked}
        </Alert>
      )}
      <NativeSelect
        label={pair ? "Pair decision" : "Run verdict"}
        data-testid="pair-decision"
        value={choice}
        disabled={pending || !!blocked}
        onChange={(event) => {
          const nextChoice = event.currentTarget.value;
          setChoice(nextChoice);
          if (!pair && nextChoice === "pass") setReason("");
          setAccepted(false);
        }}
        data={
          pair
            ? [
                { value: "", label: "Choose decision…" },
                ...Object.entries(PAIR_CHOICES).map(([value, label]) => ({ value, label })),
              ]
            : [
                { value: "neutral", label: "Neutral (clear)" },
                { value: "pass", label: "Pass" },
                { value: "fail", label: "Fail" },
              ]
        }
      />
      {pair ? (
        <Textarea
          label="Reason for this pair"
          data-testid="pair-reason"
          value={reason}
          disabled={pending || !!blocked}
          onChange={(event) => {
            setReason(event.currentTarget.value);
            setAuthored({ reference, compared });
            setAccepted(false);
          }}
          error={
            Array.from(reason.trim()).length > 500
              ? "Maximum 500 Unicode characters after trimming"
              : undefined
          }
          description="Required · 1–500 Unicode characters after trimming. Swapping does not change the note's direction."
        />
      ) : (
        <>
          {choice !== "neutral" && (
            <NativeSelect
              label="Fail reason"
              data-testid="pair-run-reason"
              value={reason}
              disabled={pending || !!blocked || choice !== "fail"}
              required={choice === "fail"}
              onChange={(event) => {
                setReason(event.currentTarget.value);
                setAccepted(false);
              }}
              data={[
                { value: "", label: "Choose reason…" },
                ...Object.entries(FAIL_REASON_LABELS).map(([value, label]) => ({ value, label })),
              ]}
            />
          )}
          <Textarea
            label="Notes (optional)"
            data-testid="pair-run-notes"
            value={notes}
            disabled={pending || !!blocked || choice === "neutral"}
            onChange={(event) => {
              setNotes(event.currentTarget.value);
              setAccepted(false);
            }}
            error={Array.from(notes).length > 500 ? "Maximum 500 Unicode characters" : undefined}
          />
        </>
      )}
      <Button
        data-testid="save-pair-review"
        disabled={!!blocked || !valid || pending}
        loading={pending}
        onClick={() => void submit()}
      >
        Save as {reviewerLabel}
      </Button>
      {pair && freshness === "stale" && (
        <Button
          variant="default"
          data-testid="reaffirm-pair-review"
          disabled={!!blocked || !unchanged || pending || !evidence}
          onClick={() => void submit("reaffirm")}
        >
          Reaffirm as {reviewerLabel}
        </Button>
      )}
      {pair && saved && (
        <Button
          color="red"
          variant="filled"
          data-testid="delete-pair-review"
          disabled={guard || pending}
          onClick={() => void submit("delete")}
        >
          Delete saved pair decision
        </Button>
      )}
      {error && (
        <Alert color="red" role="alert" data-testid="pair-save-error">
          {error} Refresh or correct the draft, then try again.
        </Alert>
      )}
      {accepted && (
        <Text role="status" data-testid="pair-save-success">
          Accepted in Manifest. Shared project autosave is pending until the project reports saved.
        </Text>
      )}
      <Text size="xs" data-testid="pair-save-policy">
        Closing or changing reviewer/target discards this dialog draft.
      </Text>
    </Stack>
  );
}
