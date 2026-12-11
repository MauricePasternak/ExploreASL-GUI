import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchModuleLogs, type LogFileInfo } from "../../lib/logViewer";
import { fetchSubjectReports } from "../../lib/reportViewer";
import { useLogViewer } from "./useLogViewer";

type SubjectModule = "structural" | "asl";

export interface SubjectViewerInventory {
  logFiles: LogFileInfo[] | null;
  reports: Set<string> | null;
  logError?: boolean;
  reportError?: boolean;
}

/** Caller-local discovery and modal state; QC also refreshes after phase changes. */
export function useSubjectViewers(
  projectRoot: string | undefined,
  processingPhase?: string,
  inventory?: SubjectViewerInventory,
) {
  const [logFiles, setLogFiles] = useState<LogFileInfo[]>([]);
  const { handleViewLog, logModal } = useLogViewer(projectRoot);
  const [discoveredReports, setExistingReports] = useState<Set<string>>(new Set());
  const [reportModalOpened, setReportModalOpened] = useState(false);
  const [reportModalModule, setReportModalModule] = useState<SubjectModule>("structural");
  const [reportModalSubjectSession, setReportModalSubjectSession] = useState("");
  const [reportModalRuns, setReportModalRuns] = useState<string[]>([]);

  useEffect(() => {
    if (!projectRoot || inventory) return;
    fetchModuleLogs(projectRoot)
      .then(setLogFiles)
      .catch((err) => {
        console.warn("Failed to fetch module logs:", err);
        setLogFiles([]);
      });
  }, [projectRoot, processingPhase, inventory]);

  useEffect(() => {
    if (!projectRoot || inventory) return;
    fetchSubjectReports(projectRoot)
      .then((reports) => {
        setExistingReports(new Set(reports.map((r) => `${r.subjectSession}:${r.module}`)));
      })
      .catch((err) => {
        console.error("Failed to fetch reports list:", err);
        setExistingReports(new Set());
      });
  }, [projectRoot, processingPhase, inventory]);

  const files = inventory ? inventory.logFiles : logFiles;
  const { structural: structuralLogInfo, asl: aslLogInfo } = useMemo(() => {
    const indexes = {
      structural: new Map<string, LogFileInfo[]>(),
      asl: new Map<string, LogFileInfo[]>(),
    };
    for (const file of files ?? []) {
      if (file.module !== "structural" && file.module !== "asl") continue;
      const index = indexes[file.module];
      const files = index.get(file.subjectSession) ?? [];
      files.push(file);
      index.set(file.subjectSession, files);
    }
    return indexes;
  }, [files]);

  const openReport = useCallback(
    (subjectSession: string, module: SubjectModule, runs: string[]) => {
      setReportModalSubjectSession(subjectSession);
      setReportModalModule(module);
      setReportModalRuns(runs);
      setReportModalOpened(true);
    },
    [],
  );

  const handleCloseReportModal = useCallback(() => {
    setReportModalOpened(false);
    setReportModalSubjectSession("");
    setReportModalRuns([]);
  }, []);

  return {
    structuralLogInfo,
    aslLogInfo,
    existingReports: inventory ? (inventory.reports ?? new Set<string>()) : discoveredReports,
    handleViewLog,
    openReport,
    logModal,
    reportModal: {
      opened: reportModalOpened,
      onClose: handleCloseReportModal,
      projectRoot,
      subjectSession: reportModalSubjectSession,
      module: reportModalModule,
      runs: reportModalRuns,
    },
  };
}
