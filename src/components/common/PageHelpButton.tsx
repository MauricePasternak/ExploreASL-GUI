import {
  ActionIcon,
  Alert,
  Button,
  Group,
  List,
  Modal,
  Stack,
  Text,
  ThemeIcon,
  Title,
  Tooltip,
} from "@mantine/core";
import { IconBook, IconChevronRight, IconHelp, IconInfoCircle } from "@tabler/icons-react";
import { useState } from "react";
import { useInRouterContext, useLocation, useNavigate, useParams } from "react-router";
import { useProjectStore } from "../../stores/projectStore";
import { visualizationSettings } from "../../stores/visualizationStore";

interface HelpContent {
  title: string;
  subtitle: string;
  goal: string;
  steps: string[];
  tipTitle?: string;
  tipContent?: string;
}

const HELP_DATA: Record<string, HelpContent> = {
  "import-0": {
    title: "Ingest DICOMs",
    subtitle: "Phase 1: Import Module",
    goal: "Scan a local raw data directory for DICOM files (.dcm).",
    steps: [
      "Click Browse and choose the source folder containing the scanner files.",
      "Leave Group by subfolder on for one folder per scan series. Turn it off for files stored together.",
      "Click Scan for DICOMs. Check the detected patterns before choosing Next: Tokenize Paths.",
    ],
    tipTitle: "Missing source folder?",
    tipContent:
      "Use Relink if a saved source moved. Review any changes to the detected paths before accepting.",
  },
  "import-1": {
    title: "Tokenize Paths",
    subtitle: "Phase 1: Import Module",
    goal: "Identify the parts of each path that describe the scan.",
    steps: [
      "Tag Subject and Modality in each Sample path. Tag Session and Run when present; each defaults to 01.",
      "Check each preview. To split names differently, use Settings → Import → Tokenizer Delimiters.",
    ],
    tipTitle: "GUI/BIDS → ExploreASL",
    tipContent:
      "Subject stays Subject. Session means Visit, Run means Session, and Modality means Scan.",
  },
  "import-2": {
    title: "Resolve Aliases",
    subtitle: "Phase 1: Import Module",
    goal: "Map raw scanner labels to standardized BIDS modalities and check identifiers.",
    steps: [
      "In Subjects, check for invalid or duplicate output IDs. Renaming does not de-identify scans.",
      "Use Sessions (visits) and Runs to order captured labels across subjects.",
      "In Modalities, map at least one ASL Acquisition or T1-weighted Acquisition. Choose Ignore for unwanted series.",
    ],
    tipTitle: "Separate M0 scan?",
    tipContent: "Map it to M0 Calibration and check its association with the ASL acquisition.",
  },
  "import-3": {
    title: "Acquisition Metadata",
    subtitle: "Phase 1: Import Module",
    goal: "Group visits by acquisition settings using your scan protocol.",
    steps: [
      "Use Edit Defaults for shared settings. Check ASL / M0 Context, scanner details and timing in the units shown.",
      "Click Save Metadata Group. For visits with different settings, select their rows and click Apply Override Metadata.",
    ],
    tipTitle: "Check the selection count",
    tipContent: "Selections include rows hidden by filters or on other pages.",
  },
  "import-4": {
    title: "Preview Import Staging",
    subtitle: "Phase 1: Import Module",
    goal: "Check where the wizard will temporarily link your source files.",
    steps: [
      "Compare each proposed Subject/Session/Run/Modality path with the source.",
      "Review Configuration and admission checks. Go back to fix missing files, duplicate paths or incomplete settings.",
    ],
    tipTitle: "Next: Run Import unavailable?",
    tipContent: "Check read access to the source and verify your execution profile in Settings.",
  },
  "import-5": {
    title: "Run Import Module",
    subtitle: "Phase 1: Import Module",
    goal: "Convert DICOMs to BIDS under rawdata/.",
    steps: [
      "Choose an execution profile and select subjects, then click Start Import. This includes every visit for each selected subject.",
      "Watch the Import log and wait for verification. Check how many subjects were committed or failed before retrying or choosing Next: Parameters.",
    ],
    tipTitle: "Replacing imported data",
    tipContent:
      "Check the file list first. Replacement overwrites the whole subject’s imported output, including older visits missing from the new import.",
  },
  "bids-review": {
    title: "BIDS Review",
    subtitle: "Phase 1: Import Module",
    goal: "Check acquisition groups and visits without converting existing BIDS images.",
    steps: [
      "Review Parameters and Subjects for each group. Give each group a distinct label.",
      "Check Skipped subjects. If a visit has conflicting acquisition groups, check the source metadata for its runs.",
      "Click Confirm and continue to save assignments. After source changes, use Re-scan BIDS and confirm again.",
    ],
    tipTitle: "BIDS validation",
    tipContent:
      "Findings are advisory. Use Run validation again to check files without updating acquisition groups.",
  },
  parameters: {
    title: "Configure Pipeline Parameters",
    subtitle: "Phase 2: Parameters Module",
    goal: "Choose processing settings that match your acquisition protocol and analysis plan.",
    steps: [
      "Under Study, calibration & atlases, review processing quality, M0 source and brain atlases.",
      "Under Processing & quantification, review Quantification and ASL Processing. Use Show advanced parameter sections for Structural and Environment.",
      "On and Off both override ExploreASL behavior. If prompted, review the proposed settings before clicking Confirm missing switch choices.",
    ],
    tipTitle: "When settings take effect",
    tipContent:
      "Accepted edits save in project.easl. The GUI writes derivatives/ExploreASL/dataPar.json when preparing the next processing run.",
  },
  processing: {
    title: "Run Processing Pipeline",
    subtitle: "Phase 3: Processing Module",
    goal: "Process selected visits, then run Population analysis separately.",
    steps: [
      "Under Subject / session selection, check the visits to process. Choose an execution profile and worker count. Under What to process, select Structural, ASL or both.",
      "Click Start. If blocked, read Resolve before starting. Expand visits with multiple ASL runs to inspect progress.",
      "For study-wide results, check the ready count, clear Structural and ASL, select Enable population analysis and use one worker. Visit checkboxes do not limit Population.",
    ],
    tipTitle: "Check results before retrying",
    tipContent:
      "Use View Errors, View Logs or View Report where available. Running again can overwrite existing results.",
  },
  "viz-selectData": {
    title: "Select Data Source",
    subtitle: "Phase 4: Visualization Module",
    goal: "Choose a Population statistics table and optionally join external covariates.",
    steps: [
      "Choose a Stats file. Check the statistic, tissue, atlas and loaded row count.",
      "For External Data, browse to a CSV, TSV or XLSX file. Use Add key pair to match subjects, visits or runs.",
      "Check Join Preview before clicking Next. Multiple external matches duplicate a stats row. Unmatched rows have missing values in the added columns.",
    ],
    tipTitle: "Changed or missing file?",
    tipContent:
      "Relink or remove the external file. Replacing it with different content resets dependent join and chart settings.",
  },
  "viz-columnTypes": {
    title: "Assign Column Types",
    subtitle: "Phase 4: Visualization Module",
    goal: "Review and adjust the automatically inferred type for each column.",
    steps: [
      "Use Continuous for measurements, Ordinal for ordered categories and Nominal for unordered groups such as site codes.",
      "Set unused columns to Excluded. Subject, Session and Run stay categorical.",
    ],
    tipTitle: "Type Affects Chart Behavior",
    tipContent:
      "Only continuous columns can be assigned to the Y-axis. Categorical columns control swarmplot grouping and color-by options.",
  },
  "viz-levelOrdering": {
    title: "Order Categorical Levels",
    subtitle: "Phase 4: Visualization Module",
    goal: "Control the display order of categories on the X-axis and in Color by.",
    steps: [
      "Choose a categorical column. Levels start in the order they appear in the file.",
      "Use the arrows to move levels into the desired order, then click Visualize.",
    ],
    tipTitle: "Column types",
    tipContent: "Changing the display order does not make a nominal column ordinal.",
  },
  manifest: {
    title: "Project Manifest",
    subtitle: "Phase 5: Manifest",
    goal: "Record QC verdicts for visits and ASL runs, then export the manifest as Markdown or HTML.",
    steps: [
      "In QC Selection, rate each eligible visit and each ASL run independently as Pass or Fail. Give a reason for every Fail.",
      "Neutral means undecided and blocks Next on eligible rows. No Info visits and their runs need no verdict.",
      "In Preview & Export, check Study Parameters, Software Manifest, QC Summary and Pipeline Summary. Verify any Methods draft against your actual processing.",
      "Use Markdown or HTML for visit-level summaries. Export ratings… saves visit and run rows as CSV or TSV.",
    ],
    tipTitle: "Re-run lockout",
    tipContent:
      "Re-running Population locks this phase until the new run completes. Verdicts are retained. Recheck any marked Stale before exporting.",
  },
  "viz-visualize": {
    title: "Explore Data",
    subtitle: "Phase 4: Visualization Module",
    goal: "Assign axes, inspect charts, and view qCBF brain images for individual data points.",
    steps: [
      "Choose X and a continuous Y. Use Color by for categories and Settings for range filters.",
      "With ordinal or continuous X, use Connect measurements by to follow a group independently of color. Lines can span missing visits. Repeated X values within a group leave its points unconnected.",
      "Click a point or use Find a scan. Verify the subject, visit and run before comparing maps.",
    ],
    tipTitle: "Compare scans",
    tipContent:
      "Use Pin current to keep one map visible while selecting another. Choose Structural to view available anatomy for the selected visit.",
  },
};

const inlineButtonStyles = `
.page-help-btn-inline {
  border: 1px solid rgba(255, 255, 255, 0.2);
  transition: transform 0.15s ease;
}
.page-help-btn-inline:hover {
  transform: scale(1.08);
}
`;

function PageHelpButtonInner() {
  const [opened, setOpened] = useState(false);
  const location = useLocation();
  const params = useParams<{ phase?: string }>();
  const navigate = useNavigate();

  const phase = params.phase;
  const activeStep = useProjectStore((s) => s.project?.uiState.import?.activeStep ?? 0);
  const vizStage = useProjectStore((s) => visualizationSettings(s.project).stage);

  const dataSource = useProjectStore((s) => s.project?.projectMeta?.dataSource);

  // Determine help content key
  let contentKey = "";
  if (phase === "import") {
    if (dataSource === "bids") {
      contentKey = "bids-review";
    } else {
      contentKey = `import-${activeStep}`;
    }
  } else if (phase === "parameters") {
    contentKey = "parameters";
  } else if (phase === "processing") {
    contentKey = "processing";
  } else if (phase === "visualization") {
    contentKey = `viz-${vizStage}`;
  } else if (phase === "manifest") {
    contentKey = "manifest";
  }

  const helpContent = HELP_DATA[contentKey];

  // Only render on project phase sub-pages that have defined help content
  if (!phase || !helpContent) {
    return null;
  }

  return (
    <>
      <style>{inlineButtonStyles}</style>
      <Tooltip label="Need help with this page?" position="top" withArrow>
        <ActionIcon
          size={30}
          radius="xl"
          variant="gradient"
          gradient={{ from: "teal", to: "blue" }}
          onClick={() => setOpened(true)}
          className="page-help-btn-inline"
          aria-label="Need help with this page?"
          data-testid="page-help-btn"
        >
          <IconHelp size={16} />
        </ActionIcon>
      </Tooltip>

      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        transitionProps={{ duration: 0 }}
        title={
          <Stack gap={2}>
            <Text size="xs" c="dimmed" fw={700} tt="uppercase" lts="1.5px">
              {helpContent.subtitle}
            </Text>
            <Title order={3} style={{ color: "var(--mantine-color-teal-filled)" }}>
              {helpContent.title}
            </Title>
          </Stack>
        }
        size="lg"
        centered
        data-testid="page-help-modal"
        attributes={{ close: { "data-testid": "page-help-modal-close" } }}
      >
        <Stack gap="md">
          <Text size="sm" style={{ lineHeight: 1.6 }}>
            {helpContent.goal}
          </Text>

          <Text fw={600} size="sm" mt="xs">
            What you need to do here:
          </Text>

          <List
            type="ordered"
            spacing="sm"
            size="sm"
            icon={
              <ThemeIcon color="teal" size={20} radius="xl">
                <IconChevronRight size={12} />
              </ThemeIcon>
            }
          >
            {helpContent.steps.map((step, idx) => (
              <List.Item key={idx}>{step}</List.Item>
            ))}
          </List>

          {helpContent.tipTitle && helpContent.tipContent && (
            <Alert
              variant="light"
              color="blue"
              title={helpContent.tipTitle}
              icon={<IconInfoCircle size={18} />}
              mt="sm"
            >
              <Text size="sm" style={{ lineHeight: 1.5 }}>
                {helpContent.tipContent}
              </Text>
            </Alert>
          )}

          <Group justify="flex-end" mt="md">
            <Button
              variant="light"
              color="teal"
              leftSection={<IconBook size={16} />}
              onClick={() => {
                setOpened(false);
                navigate("/overview", { state: { from: location.pathname } });
              }}
              data-testid="page-help-modal-overview-btn"
            >
              Open Full Overview Guide
            </Button>
            <Button
              variant="default"
              onClick={() => setOpened(false)}
              data-testid="page-help-modal-dismiss-btn"
            >
              Got it
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}

export default function PageHelpButton() {
  const inRouter = useInRouterContext();
  if (!inRouter) {
    return null;
  }
  return <PageHelpButtonInner />;
}
