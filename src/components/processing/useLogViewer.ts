import { useCallback, useEffect, useRef, useState } from "react";
import { fetchLogContent, type LogContent, type LogFileInfo } from "../../lib/logViewer";
import { captureProjectLease, type ProjectLease } from "../../lib/projectLifecycle";

interface LogView {
  opened: boolean;
  projectRoot: string;
  lease: ProjectLease | null;
  subjectSession: string;
  module: LogFileInfo["module"];
  logContent: LogContent | null;
  error: string | null;
}

export function useLogViewer(projectRoot: string | undefined) {
  const [log, setLog] = useState<LogView | null>(null);
  const requestId = useRef(0);

  if (log && (log.projectRoot !== projectRoot || log.lease !== captureProjectLease())) {
    setLog(null);
  }

  const invalidateRequest = useCallback(() => {
    requestId.current++;
  }, []);
  useEffect(() => invalidateRequest, [projectRoot, invalidateRequest]);

  const handleViewLog = useCallback(
    async (subjectSession: string, module: LogFileInfo["module"]) => {
      const lease = captureProjectLease();
      if (!projectRoot || (lease && lease.rootPath !== projectRoot)) return;
      const id = ++requestId.current;
      const target = { opened: true, projectRoot, subjectSession, module, lease };
      setLog({ ...target, logContent: null, error: null });

      let logContent: LogContent | null = null;
      let error: string | null = null;
      try {
        logContent = await fetchLogContent(projectRoot, subjectSession, module);
      } catch {
        error =
          module === "population"
            ? "Failed to load population log content"
            : "Failed to load log content";
      }
      if (id === requestId.current && lease === captureProjectLease()) {
        setLog({ ...target, logContent, error });
      }
    },
    [projectRoot],
  );

  return {
    handleViewLog,
    logModal: {
      opened: log?.opened ?? false,
      onClose: () => {
        invalidateRequest();
        setLog(
          (current) => current && { ...current, opened: false, logContent: null, error: null },
        );
      },
      subjectSession: log?.subjectSession ?? "",
      module: log?.module ?? "structural",
      logContent: log?.logContent ?? null,
      error: log?.error ?? null,
      loading: log?.opened === true && log.logContent === null && log.error === null,
    },
  };
}
