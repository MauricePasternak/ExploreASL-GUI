import { useEffect, useMemo, useState } from "react";
import { isActiveProcessingPhase, useProcessingStore } from "../stores/processingStore";
import { useProjectStore } from "../stores/projectStore";
import { captureProjectLease, isCurrentProjectLease } from "../lib/projectLifecycle";
import { loadLockStatus, loadSubjects } from "../lib/processingEvents";
import { fetchModuleLogs, type LogFileInfo } from "../lib/logViewer";
import { fetchSubjectReports } from "../lib/reportViewer";
import { normalizeAslRunId } from "../lib/aslRun";
import type { SubjectInfo, SubjectModuleStatus } from "../schemas/processingSchemas";

interface Discovery {
  owner: object;
  subjects: SubjectInfo[] | null;
  statuses: SubjectModuleStatus[] | null;
  logFiles: LogFileInfo[] | null;
  reports: Set<string> | null;
  logError: boolean;
  reportError: boolean;
  error: string | null;
}

/** Page-owned observations; independent Manifest reads cannot verify this visit. */
export function useProcessingSync() {
  const project = useProjectStore((s) => s.project);
  const active = useProcessingStore((s) => isActiveProcessingPhase(s.processingPhase));
  const runId = useProcessingStore((s) => s.snapshot?.runId);
  const root = project?.projectMeta.rootPath;
  const source = project?.projectMeta.dataSource;
  const generation = project?.activationGeneration;
  const [refresh, setRefresh] = useState(0);
  const owner = useMemo(
    () => ({ current: true, root, source, generation, active, runId, refresh }),
    [root, source, generation, active, runId, refresh],
  );
  const [discovery, setDiscovery] = useState<Discovery | null>(null);
  const lease = captureProjectLease();
  const isCurrent = () =>
    owner.current &&
    isCurrentProjectLease(lease) &&
    !active &&
    !isActiveProcessingPhase(useProcessingStore.getState().processingPhase) &&
    useProcessingStore.getState().snapshot?.runId === runId &&
    useProjectStore.getState().project?.projectMeta.dataSource === source;

  useEffect(() => {
    let cancelled = false;
    owner.current = true;
    const current = () =>
      !cancelled &&
      owner.current &&
      isCurrentProjectLease(lease) &&
      !active &&
      !isActiveProcessingPhase(useProcessingStore.getState().processingPhase) &&
      useProcessingStore.getState().snapshot?.runId === runId;
    const publish = (update: Partial<Discovery>) => {
      if (!current()) return;
      setDiscovery((previous) => ({
        owner,
        subjects: null,
        statuses: null,
        logFiles: null,
        reports: null,
        logError: false,
        reportError: false,
        error: null,
        ...(previous?.owner === owner ? previous : {}),
        ...update,
      }));
    };
    async function discover() {
      await Promise.resolve();
      if (!root || !current()) return;
      try {
        const subjects = (await loadSubjects(root, source)).map((subject) => ({
          ...subject,
          aslRuns: (subject.aslRuns ?? []).map(normalizeAslRunId),
        }));
        if (!current()) return;
        publish({ subjects });
        useProcessingStore.getState().setAvailableSubjects(subjects);
        const statuses = await loadLockStatus(root);
        if (!current()) return;
        publish({ statuses });
        useProcessingStore.setState({ subjectStatuses: statuses });
      } catch (error) {
        publish({ error: `Could not check processing data: ${String(error)}` });
      }
      if (!current()) return;
      // Optional metadata starts after required discovery, never in its critical path.
      void fetchModuleLogs(root).then(
        (logFiles) => publish({ logFiles }),
        () => publish({ logError: true }),
      );
      void fetchSubjectReports(root).then(
        (reports) =>
          publish({ reports: new Set(reports.map((r) => `${r.subjectSession}:${r.module}`)) }),
        () => publish({ reportError: true }),
      );
    }
    void discover();
    return () => {
      cancelled = true;
      owner.current = false;
    };
  }, [owner, root, source, lease, active, runId]);

  const current = discovery?.owner === owner && isCurrent() ? discovery : null;
  return {
    subjects: current?.subjects ?? null,
    statuses: current?.statuses ?? null,
    logFiles: current?.logFiles ?? null,
    reports: current?.reports ?? null,
    logError: current?.logError ?? false,
    reportError: current?.reportError ?? false,
    error: current?.error ?? null,
    verified: current?.subjects != null && current.statuses != null && !current.error,
    isCurrent,
    retry: () => setRefresh((value) => value + 1),
  };
}
