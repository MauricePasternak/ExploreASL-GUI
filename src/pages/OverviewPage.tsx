import {
  Accordion,
  Alert,
  Badge,
  Button,
  Card,
  Divider,
  Grid,
  Group,
  Stack,
  Tabs,
  Text,
  ThemeIcon,
  Title,
  Tooltip,
} from "@mantine/core";
import {
  IconAdjustments,
  IconArrowLeft,
  IconBrain,
  IconBug,
  IconChartDots,
  IconCheck,
  IconCopy,
  IconDatabase,
  IconExclamationMark,
  IconExternalLink,
  IconEye,
  IconFileImport,
  IconFileReport,
  IconFileText,
  IconFolder,
  IconFolderOpen,
  IconHelpCircle,
  IconListCheck,
  IconPlayerPlay,
  IconPlus,
  IconRoute,
  IconSettings,
  IconTags,
} from "@tabler/icons-react";
import { appLogDir } from "@tauri-apps/api/path";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";

interface TreeRowProps {
  level: number;
  label: string;
  badge?: string;
  badgeColor?: string;
  isFolder?: boolean;
}

function TreeRow({ level, label, badge, badgeColor = "blue", isFolder = false }: TreeRowProps) {
  const Icon = isFolder ? IconFolder : IconFileText;
  return (
    <Group
      gap="xs"
      style={{ paddingLeft: level * 20, paddingTop: 2, paddingBottom: 2 }}
      wrap="nowrap"
    >
      {level > 0 && (
        <span
          style={{
            color: "var(--mantine-color-gray-4)",
            fontFamily: "monospace",
            userSelect: "none",
          }}
        >
          └──{" "}
        </span>
      )}
      <ThemeIcon color={isFolder ? "teal" : "gray"} size="xs" variant="subtle">
        <Icon size={14} />
      </ThemeIcon>
      <Text ff="monospace" size="sm" style={{ whiteSpace: "nowrap" }}>
        {label}
      </Text>
      {badge && (
        <Badge size="xs" color={badgeColor} variant="light">
          {badge}
        </Badge>
      )}
    </Group>
  );
}

export default function OverviewPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = location.state?.from;
  const isFromProject = fromPath && fromPath !== "/" && fromPath !== "/overview";
  const [bibtexCopied, setBibtexCopied] = useState(false);
  const [resolvedLogDir, setResolvedLogDir] = useState("");
  const [logDirCopied, setLogDirCopied] = useState(false);
  const [logError, setLogError] = useState("");

  useEffect(() => {
    let active = true;
    async function fetchLogDir() {
      try {
        const directory = await appLogDir();
        if (active) {
          setResolvedLogDir(directory);
        }
      } catch (e) {
        console.error("Failed to resolve log directory:", e);
        if (active) setLogError(`Could not resolve the log directory: ${String(e)}`);
      }
    }
    void fetchLogDir();
    return () => {
      active = false;
    };
  }, []);

  const handleCopyLogDir = async () => {
    if (!resolvedLogDir) return;
    setLogDirCopied(false);
    setLogError("");
    try {
      await writeText(resolvedLogDir);
      setLogDirCopied(true);
    } catch (e) {
      console.error("Failed to copy log directory:", e);
      setLogError(`Could not copy the log directory. Copy the path manually: ${String(e)}`);
    }
  };

  const bibtexEntry = String.raw`@article{mutsaerts2020exploreasl-a04,
  year     = {2020},
  title    = {{ExploreASL}: An image processing pipeline for multi-center {ASL} perfusion {MRI} studies},
  author   = {Mutsaerts, Henk J. M. M. and Petr, Jan and Groot, Paul and Vandemaele, Pieter and
              Ingala, Silvia and Robertson, Andrew D. and V{\'a}clav{\r{u}}, Lena and Groote, Inge and
              Kuijf, Hugo and Zelaya, Fernando and O'Daly, Owen and Hilal, Saima and
              Wink, Alle Meije and Kant, Ilse and Caan, Matthan W. A. and Morgan, Catherine and
              de Bresser, Jeroen and Lysvik, Elisabeth and Schrantee, Anouk and Bj{\o}rnebekk, Astrid and
              Clement, Patricia and Shirzadi, Zahra and Kuijer, Joost P. A. and Wottschel, Viktor and
              Anazodo, Udunna C. and Pajkrt, Dasja and Richard, Edo and Bokkers, Reinoud P. H. and
              Reneman, Liesbeth and Masellis, Mario and G{\"u}nther, Matthias and MacIntosh, Bradley J. and
              Achten, Eric and Chappell, Michael A. and van Osch, Matthias J. P. and Golay, Xavier and
              Thomas, David L. and De Vita, Enrico and Bj{\o}rnerud, Atle and Nederveen, Aart and
              Hendrikse, Jeroen and Asllani, Iris and Barkhof, Frederik},
  journal  = {{NeuroImage}},
  issn     = {1053-8119},
  doi      = {10.1016/j.neuroimage.2020.117031},
  pmid     = {32526385},
  pages    = {117031},
  volume   = {219}
}`;

  const handleCopyBibtex = async () => {
    await navigator.clipboard.writeText(bibtexEntry);
    setBibtexCopied(true);
    setTimeout(() => setBibtexCopied(false), 2000);
  };

  return (
    <Stack
      gap="xl"
      style={{ maxWidth: 1000, margin: "0 auto", paddingBottom: 40 }}
      data-testid="overview-page"
    >
      {/* Header section */}
      <Group justify="space-between" align="center">
        <Stack gap={4}>
          <Title
            order={1}
            data-testid="overview-title"
            style={{ color: "var(--mantine-color-teal-filled)" }}
          >
            ExploreASL GUI Overview
          </Title>
          <Text c="dimmed" size="sm">
            Set up a project, process arterial spin labeling (ASL) scans, and review the results.
          </Text>
        </Stack>
        <Button
          leftSection={<IconArrowLeft size={16} />}
          variant="light"
          onClick={() => navigate(isFromProject ? fromPath : "/")}
          data-testid="overview-back-btn"
        >
          {isFromProject ? "Back to Project" : "Back to Home"}
        </Button>
      </Group>

      {/* Nomenclature Callout */}
      <Alert
        color="blue"
        title="GUI/BIDS and ExploreASL terminology"
        icon={<IconHelpCircle size={18} />}
        data-testid="nomenclature-callout"
      >
        <Text size="sm">
          The GUI uses Brain Imaging Data Structure (BIDS) terms. One session is a visit and can
          include several runs. Compare these labels when reading ExploreASL logs:
        </Text>
        <Grid mt="sm" gap="xs">
          <Grid.Col span={{ base: 6, sm: 3 }}>
            <Card p="xs" withBorder>
              <Text fw={700} size="xs">
                Subject
              </Text>
              <Text size="xs" c="dimmed">
                Subject (ExploreASL)
              </Text>
            </Card>
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 3 }}>
            <Card p="xs" withBorder>
              <Text fw={700} size="xs">
                Session
              </Text>
              <Text size="xs" c="dimmed">
                Visit (ExploreASL)
              </Text>
            </Card>
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 3 }}>
            <Card p="xs" withBorder>
              <Text fw={700} size="xs">
                Run
              </Text>
              <Text size="xs" c="dimmed">
                Session (ExploreASL)
              </Text>
            </Card>
          </Grid.Col>
          <Grid.Col span={{ base: 6, sm: 3 }}>
            <Card p="xs" withBorder>
              <Text fw={700} size="xs">
                Modality
              </Text>
              <Text size="xs" c="dimmed">
                Scan (ExploreASL)
              </Text>
            </Card>
          </Grid.Col>
        </Grid>
      </Alert>

      {/* Prerequisites & Setup Section */}
      <Stack gap="md" data-testid="section-prerequisites">
        <Group gap="xs">
          <ThemeIcon color="blue" size="lg" radius="xl">
            <IconSettings size={20} />
          </ThemeIcon>
          <Title order={2} component="h1">
            Prerequisites & Setup
          </Title>
        </Group>
        <Text size="sm">
          Creating or opening a project requires a valid execution profile, even for BIDS Review.
          Use MATLAB with ExploreASL or a compatible ExploreASL container with Apptainer or
          Singularity.
        </Text>

        <Alert
          color="teal"
          title="Detailed Installation Tutorial"
          icon={<IconHelpCircle size={18} />}
          data-testid="install-tutorial-callout"
        >
          <Text size="sm">
            <Text
              component="a"
              href="https://exploreasl.github.io/Documentation/latest/Tutorials-Install/"
              data-testid="overview-install-tutorial-link"
              target="_blank"
              rel="noopener noreferrer"
              c="blue"
              size="sm"
            >
              ExploreASL installation guide
              <IconExternalLink size={12} style={{ marginLeft: 4, verticalAlign: "middle" }} />
            </Text>
          </Text>
        </Alert>

        <Accordion variant="separated" data-testid="prerequisites-accordion">
          <Accordion.Item value="matlab">
            <Accordion.Control
              data-testid="overview-matlab-toggle"
              icon={<IconSettings size={16} color="var(--mantine-color-blue-filled)" />}
            >
              <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                MATLAB installation
              </Title>
            </Accordion.Control>
            <Accordion.Panel>
              <Text size="sm">
                For a MATLAB profile, install MATLAB from{" "}
                <Text
                  component="a"
                  href="https://www.mathworks.com/downloads/"
                  data-testid="overview-matlab-download-link"
                  target="_blank"
                  rel="noopener noreferrer"
                  c="blue"
                  size="sm"
                >
                  mathworks.com/downloads
                  <IconExternalLink size={12} style={{ marginLeft: 4, verticalAlign: "middle" }} />
                </Text>{" "}
                and check that it opens under your license. A container profile does not require a
                local MATLAB installation.
              </Text>
            </Accordion.Panel>
          </Accordion.Item>

          <Accordion.Item value="exploreasl-download">
            <Accordion.Control
              data-testid="overview-exploreasl-download-toggle"
              icon={<IconFolder size={16} color="var(--mantine-color-blue-filled)" />}
            >
              <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                ExploreASL installation
              </Title>
            </Accordion.Control>
            <Accordion.Panel>
              <Text size="sm">
                Choose a build that supports your acquisition. For MATLAB, download ExploreASL from{" "}
                <Text
                  component="a"
                  href="https://github.com/ExploreASL/ExploreASL"
                  data-testid="overview-exploreasl-repository-link"
                  target="_blank"
                  rel="noopener noreferrer"
                  c="blue"
                  size="sm"
                >
                  github.com/ExploreASL/ExploreASL
                  <IconExternalLink size={12} style={{ marginLeft: 4, verticalAlign: "middle" }} />
                </Text>{" "}
                and locate the extracted folder containing <code>ExploreASL.m</code>. For Apptainer,
                locate your ExploreASL image file (<code>.sif</code>).
              </Text>
            </Accordion.Panel>
          </Accordion.Item>

          <Accordion.Item value="exploreasl-configure">
            <Accordion.Control
              data-testid="overview-exploreasl-configure-toggle"
              icon={<IconRoute size={16} color="var(--mantine-color-blue-filled)" />}
            >
              <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                Configure Execution Profiles
              </Title>
            </Accordion.Control>
            <Accordion.Panel>
              <Text size="sm" mb="xs">
                Open <strong>Settings → Execution Profiles → Add Profile</strong>. Choose a type and
                enter a label.
              </Text>
              <Text size="sm" component="div" mb="xs">
                <ul style={{ margin: 0, paddingLeft: 20 }}>
                  <li>
                    <strong>MATLAB:</strong> Use Detect MATLAB or Browse to select the executable.
                    Set ExploreASL path to the folder containing <code>ExploreASL.m</code>.
                  </li>
                  <li>
                    <strong>Apptainer:</strong> Set SIF path to the image file. Use Detect Apptainer
                    or Browse to select the Apptainer or Singularity executable.
                  </li>
                </ul>
              </Text>
              <Text size="xs" c="dimmed">
                Click Save Profile, then Save & Close. Saving checks paths, not license or scan
                compatibility. Choose the profile when starting import or processing.
              </Text>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      </Stack>

      <Divider />

      {/* Project Management Section */}
      <Stack gap="md" data-testid="section-project-management">
        <Group gap="xs">
          <ThemeIcon color="teal" size="lg" radius="xl">
            <IconFolder size={20} />
          </ThemeIcon>
          <Title order={2} component="h1">
            Project Management
          </Title>
        </Group>
        <Text size="sm">
          Keep each study in its own folder. The <code>project.easl</code> file stores GUI settings
          and progress, not scans or results.
        </Text>

        <Accordion variant="separated" data-testid="project-management-accordion">
          <Accordion.Item value="what-is-project">
            <Accordion.Control
              data-testid="overview-what-is-project-toggle"
              icon={<IconFolder size={16} color="var(--mantine-color-teal-filled)" />}
            >
              <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                What is a "Project"?
              </Title>
            </Accordion.Control>
            <Accordion.Panel>
              <Text size="sm" mb="xs" data-testid="project-saving-description">
                Accepted edits autosave after two seconds of inactivity. If an invalid field or save
                error blocks navigation, correct the problem and retry Save.
              </Text>

              <Text fw={600} size="sm" mt="md" mb="xs" data-testid="project-structure-title">
                Example project after DICOM import and processing
              </Text>
              <Card
                withBorder
                p="md"
                bg="var(--mantine-color-gray-0)"
                radius="sm"
                style={{ overflowX: "auto" }}
              >
                <Stack gap={2}>
                  <TreeRow level={0} label="my_exploreasl_project/" isFolder />
                  <TreeRow
                    level={1}
                    label="project.easl"
                    badge="Project config"
                    badgeColor="grape"
                  />
                  <TreeRow
                    level={1}
                    label="rawdata/"
                    isFolder
                    badge="Standardized BIDS format"
                    badgeColor="teal"
                  />
                  <TreeRow level={2} label="dataset_description.json" />
                  <TreeRow level={2} label="sub-001Philips/" isFolder />
                  <TreeRow level={3} label="ses-01/" isFolder />
                  <TreeRow level={4} label="anat/" isFolder />
                  <TreeRow level={5} label="sub-001Philips_ses-01_T1w.nii.gz" />
                  <TreeRow level={5} label="sub-001Philips_ses-01_T1w.json" />
                  <TreeRow level={4} label="perf/" isFolder />
                  <TreeRow level={5} label="sub-001Philips_ses-01_asl.nii.gz" />
                  <TreeRow level={5} label="sub-001Philips_ses-01_asl.json" />
                  <TreeRow level={5} label="sub-001Philips_ses-01_aslcontext.tsv" />
                  <TreeRow
                    level={1}
                    label="derivatives/"
                    isFolder
                    badge="Outputs & QC reports"
                    badgeColor="orange"
                  />
                  <TreeRow level={2} label="ExploreASL/" isFolder />
                  <TreeRow
                    level={3}
                    label="dataPar.json"
                    badge="Processing parameters"
                    badgeColor="grape"
                  />
                  <TreeRow level={3} label="Population/" isFolder />
                  <TreeRow level={4} label="Stats/" isFolder />
                </Stack>
              </Card>
            </Accordion.Panel>
          </Accordion.Item>

          <Accordion.Item value="create-project">
            <Accordion.Control
              data-testid="overview-create-project-toggle"
              icon={<IconPlus size={16} color="var(--mantine-color-teal-filled)" />}
            >
              <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                Creating a New Project
              </Title>
            </Accordion.Control>
            <Accordion.Panel>
              <Text size="sm" mb="xs">
                Under <strong>New project</strong>, click <strong>Choose folder</strong>. For BIDS,
                use a writable copy of the dataset root containing the <code>sub-*</code> folders.
                For DICOM, choose a writable output folder and select the scanner files later.
              </Text>
              <Text size="xs" c="dimmed">
                Choose the project type and review <strong>What will change?</strong> before
                clicking <strong>Create project</strong>. You cannot switch between BIDS and DICOM
                later.
              </Text>
            </Accordion.Panel>
          </Accordion.Item>

          <Accordion.Item value="open-project">
            <Accordion.Control
              data-testid="overview-open-project-toggle"
              icon={<IconFolderOpen size={16} color="var(--mantine-color-teal-filled)" />}
            >
              <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                Opening an Existing Project
              </Title>
            </Accordion.Control>
            <Accordion.Panel>
              <Text size="sm">
                Use <strong>Choose project file</strong> to open <code>project.easl</code> or select
                a project under <strong>Recent projects</strong>. If you copied the whole folder,
                choose <strong>Copied</strong> when prompted.
              </Text>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>

        <Alert
          color="grape"
          title="Citing the GUI and processing engine"
          icon={<IconExclamationMark size={18} />}
          mt="md"
          data-testid="exploreasl-citation-callout"
        >
          <Text size="sm" mb="xs">
            <strong>GUI:</strong> Cite Maurice Pasternak, <em>ExploreASL GUI</em> [software].
            Include the tag or commit you used.
          </Text>
          <Text size="sm" mb="xs">
            <strong>Processing engine:</strong> If you used ExploreASL, also cite this paper:
          </Text>
          <Text size="xs" mb="xs">
            Mutsaerts, H. J. M. M. et al. ExploreASL: An image processing pipeline for multi-center
            ASL perfusion MRI studies. <em>NeuroImage</em> 219, 117031 (2020).
          </Text>
          <Group gap="xs">
            <Text
              component="a"
              href="https://pubmed.ncbi.nlm.nih.gov/32526385/"
              data-testid="overview-exploreasl-pubmed-link"
              target="_blank"
              rel="noopener noreferrer"
              c="blue"
              size="xs"
            >
              PubMed
            </Text>
            <Text size="xs" c="dimmed">
              |
            </Text>
            <Text
              component="a"
              href="https://doi.org/10.1016/j.neuroimage.2020.117031"
              data-testid="overview-exploreasl-doi-link"
              target="_blank"
              rel="noopener noreferrer"
              c="blue"
              size="xs"
            >
              DOI
            </Text>
          </Group>
          <Tooltip label="Copies only the ExploreASL processing engine paper" withArrow>
            <Button
              variant="subtle"
              size="compact-xs"
              leftSection={bibtexCopied ? <IconCheck size={14} /> : <IconCopy size={14} />}
              onClick={handleCopyBibtex}
              mt="xs"
              color={bibtexCopied ? "teal" : "gray"}
              data-testid="copy-bibtex-btn"
            >
              {bibtexCopied ? "Engine paper BibTeX copied" : "Copy BibTeX for the engine paper"}
            </Button>
          </Tooltip>
        </Alert>
      </Stack>

      <Divider />

      {/* Troubleshooting & Debugging */}
      <Stack gap="md" data-testid="section-troubleshooting">
        <Group gap="xs">
          <ThemeIcon color="orange" size="lg" radius="xl">
            <IconBug size={20} />
          </ThemeIcon>
          <Title order={2} component="h1">
            Troubleshooting & Debugging
          </Title>
        </Group>
        <Text size="sm">
          For bug reports, describe the steps and expected result using a minimal example with
          synthetic or public data.
        </Text>
        <Alert
          color="yellow"
          title="Review before sharing"
          icon={<IconExclamationMark size={18} />}
          data-testid="diagnostic-privacy-warning"
        >
          <Text size="sm" data-testid="diagnostic-privacy-description">
            Snapshots, error reports and logs may include sensitive study data, subject identifiers,
            and local file paths. Share only a minimal, redacted excerpt. Keep full diagnostics and
            project files private.
          </Text>
        </Alert>
        <Accordion variant="separated" data-testid="troubleshooting-accordion">
          <Accordion.Item value="shortcuts">
            <Accordion.Control
              data-testid="overview-shortcuts-toggle"
              icon={<IconCopy size={16} color="var(--mantine-color-orange-filled)" />}
            >
              <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                Capturing State Snapshots (Ctrl+Shift+D)
              </Title>
            </Accordion.Control>
            <Accordion.Panel>
              <Text size="sm">
                Press <strong>Ctrl+Shift+D</strong> to copy a JSON snapshot to the clipboard.
                Inspect the current page, settings and recent actions locally.
              </Text>
            </Accordion.Panel>
          </Accordion.Item>

          <Accordion.Item value="logs">
            <Accordion.Control
              data-testid="overview-logs-toggle"
              icon={<IconFileText size={16} color="var(--mantine-color-orange-filled)" />}
            >
              <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                Accessing Log Files
              </Title>
            </Accordion.Control>
            <Accordion.Panel>
              <Text size="sm" mb="xs" data-testid="log-capture-description">
                Check the directory below for import, processing and GUI messages. Files rotate at 5
                MiB, retaining up to five archived files plus the active file. Native debug builds
                also write to <code>exploreasl-gui-logs/dev.log</code> in the OS temporary
                directory.
              </Text>
              <Text size="sm" mt="sm" data-testid="active-log-directory">
                Application log directory:{" "}
                <code style={{ wordBreak: "break-all" }}>{resolvedLogDir || "Not resolved"}</code>
              </Text>
              <Button
                mt="xs"
                variant="light"
                leftSection={logDirCopied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                disabled={!resolvedLogDir}
                onClick={handleCopyLogDir}
                aria-live="polite"
                data-testid="copy-log-directory-btn"
              >
                {logDirCopied ? "Log directory copied" : "Copy log directory"}
              </Button>
              {logError && (
                <Alert color="red" role="alert" mt="xs" data-testid="log-directory-error">
                  {logError}
                </Alert>
              )}
            </Accordion.Panel>
          </Accordion.Item>

          <Accordion.Item value="error-boundary">
            <Accordion.Control
              data-testid="overview-error-boundary-toggle"
              icon={<IconExclamationMark size={16} color="var(--mantine-color-orange-filled)" />}
            >
              <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                Error reports
              </Title>
            </Accordion.Control>
            <Accordion.Panel>
              <Text size="sm">
                If the crash screen appears, use <strong>Copy error report</strong> to inspect the
                error and stack trace locally.
              </Text>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      </Stack>

      <Divider />

      {/* Workflow Map */}
      <Card padding="lg" radius="md" withBorder>
        <Title order={3} mb="md" data-testid="workflow-map-title">
          Workflow Map
        </Title>
        <Grid gap="md" align="stretch" data-testid="workflow-map-grid">
          <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
            <Card
              p="sm"
              radius="sm"
              style={{
                backgroundColor: "var(--mantine-color-blue-light)",
                borderLeft: "4px solid var(--mantine-color-blue-filled)",
                height: "100%",
              }}
            >
              <Group gap="xs" mb={8}>
                <ThemeIcon color="blue" size="sm">
                  <IconDatabase size={14} />
                </ThemeIcon>
                <Text fw={700} size="sm">
                  1. Import Dataset
                </Text>
              </Group>
              <Text size="xs" c="dimmed">
                Convert DICOMs or review existing BIDS images.
              </Text>
            </Card>
          </Grid.Col>

          <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
            <Card
              p="sm"
              radius="sm"
              style={{
                backgroundColor: "var(--mantine-color-grape-light)",
                borderLeft: "4px solid var(--mantine-color-grape-filled)",
                height: "100%",
              }}
            >
              <Group gap="xs" mb={8}>
                <ThemeIcon color="grape" size="sm">
                  <IconRoute size={14} />
                </ThemeIcon>
                <Text fw={700} size="sm">
                  2. Define Parameters
                </Text>
              </Group>
              <Text size="xs" c="dimmed">
                Choose calibration, processing and atlas settings.
              </Text>
            </Card>
          </Grid.Col>

          <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
            <Card
              p="sm"
              radius="sm"
              style={{
                backgroundColor: "var(--mantine-color-teal-light)",
                borderLeft: "4px solid var(--mantine-color-teal-filled)",
                height: "100%",
              }}
            >
              <Group gap="xs" mb={8}>
                <ThemeIcon color="teal" size="sm">
                  <IconPlayerPlay size={14} />
                </ThemeIcon>
                <Text fw={700} size="sm">
                  3. Process
                </Text>
              </Group>
              <Text size="xs" c="dimmed">
                Process individual visits, then run Population analysis separately.
              </Text>
            </Card>
          </Grid.Col>

          <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
            <Card
              p="sm"
              radius="sm"
              style={{
                backgroundColor: "var(--mantine-color-orange-light)",
                borderLeft: "4px solid var(--mantine-color-orange-filled)",
                height: "100%",
              }}
            >
              <Group gap="xs" mb={8}>
                <ThemeIcon color="orange" size="sm">
                  <IconChartDots size={14} />
                </ThemeIcon>
                <Text fw={700} size="sm">
                  4. Visualize Dataset
                </Text>
              </Group>
              <Text size="xs" c="dimmed">
                Plot regional measurements and inspect blood flow maps.
              </Text>
            </Card>
          </Grid.Col>

          <Grid.Col span={{ base: 12, sm: 6, md: 4 }}>
            <Card
              p="sm"
              radius="sm"
              style={{
                backgroundColor: "var(--mantine-color-teal-light)",
                borderLeft: "4px solid var(--mantine-color-teal-filled)",
                height: "100%",
              }}
            >
              <Group gap="xs" mb={8}>
                <ThemeIcon color="teal" size="sm">
                  <IconFileReport size={14} />
                </ThemeIcon>
                <Text fw={700} size="sm">
                  5. Manifest
                </Text>
              </Group>
              <Text size="xs" c="dimmed">
                Review visits and ASL runs, then export the manifest or ratings.
              </Text>
            </Card>
          </Grid.Col>
        </Grid>
      </Card>

      <Divider />

      {/* DETAILED WORKFLOW BREAKDOWN */}
      <Stack gap="xl">
        {/* STEP 1: IMPORT DATASET */}
        <Stack gap="md" data-testid="section-import">
          <Group gap="xs">
            <ThemeIcon color="blue" size="lg" radius="xl">
              <IconDatabase size={20} />
            </ThemeIcon>
            <Title order={2} component="h1">
              1. Dataset Import (DICOM or BIDS-direct)
            </Title>
          </Group>
          <Text size="sm">
            Follow the tab for your project source. BIDS validation checks the dataset locally.
            Findings are advisory and do not determine processing eligibility.
          </Text>

          <Tabs defaultValue="dicom" data-testid="import-tabs">
            <Tabs.List mb="md">
              <Tabs.Tab
                value="dicom"
                leftSection={<IconDatabase size={16} />}
                data-testid="tab-dicom"
              >
                DICOM Import Wizard
              </Tabs.Tab>
              <Tabs.Tab value="bids" leftSection={<IconCheck size={16} />} data-testid="tab-bids">
                Direct BIDS Import
              </Tabs.Tab>
            </Tabs.List>

            <Tabs.Panel value="dicom">
              <Accordion variant="separated" data-testid="import-accordion">
                <Accordion.Item value="ingest">
                  <Accordion.Control
                    data-testid="overview-ingest-toggle"
                    icon={<IconDatabase size={16} color="var(--mantine-color-blue-filled)" />}
                  >
                    <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                      1.1 Ingest DICOMs
                    </Title>
                  </Accordion.Control>
                  <Accordion.Panel>
                    <Text size="sm">
                      Browse to the source folder containing <code>.dcm</code> files. Leave{" "}
                      <strong>Group by subfolder</strong> on for one folder per series. Click{" "}
                      <strong>Scan for DICOMs</strong> and check the detected paths.
                    </Text>
                  </Accordion.Panel>
                </Accordion.Item>

                <Accordion.Item value="tokenize">
                  <Accordion.Control
                    data-testid="overview-tokenize-toggle"
                    icon={<IconRoute size={16} color="var(--mantine-color-blue-filled)" />}
                  >
                    <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                      1.2 Tokenize Paths
                    </Title>
                  </Accordion.Control>
                  <Accordion.Panel>
                    <Text size="sm">
                      Tag Subject and Modality in each sample path. Tag Session and Run if present;
                      each defaults to <code>01</code>. Check the preview for every pattern.
                    </Text>
                  </Accordion.Panel>
                </Accordion.Item>

                <Accordion.Item value="aliases">
                  <Accordion.Control
                    data-testid="overview-aliases-toggle"
                    icon={<IconTags size={16} color="var(--mantine-color-blue-filled)" />}
                  >
                    <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                      1.3 Resolve Aliases
                    </Title>
                  </Accordion.Control>
                  <Accordion.Panel>
                    <Text size="sm">
                      Check subject IDs and the order of visits and runs. Map each series to its
                      scan type or choose Ignore. Renaming subjects does not de-identify the data.
                    </Text>
                  </Accordion.Panel>
                </Accordion.Item>

                <Accordion.Item value="metadata">
                  <Accordion.Control
                    data-testid="overview-metadata-toggle"
                    icon={<IconFileImport size={16} color="var(--mantine-color-blue-filled)" />}
                  >
                    <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                      1.4 Metadata (ASL Acquisition Parameters)
                    </Title>
                  </Accordion.Control>
                  <Accordion.Panel>
                    <Text size="sm">
                      Use <strong>Edit Defaults</strong> for shared ASL timing, volume order and M0
                      calibration. Select visits with different settings and use{" "}
                      <strong>Apply Override Metadata</strong>. Check the count for hidden
                      selections.
                    </Text>
                    <Alert
                      color="yellow"
                      title="Unsure about acquisition parameters?"
                      icon={<IconHelpCircle size={16} />}
                      mt="xs"
                    >
                      <Text size="xs">
                        Confirm the protocol and units with the scanner team. Use{" "}
                        <Text
                          component="a"
                          href="https://dicom.offis.de/en/dcmtk/dcmtk-tools/"
                          data-testid="overview-dcmtk-link"
                          target="_blank"
                          rel="noopener noreferrer"
                          c="blue"
                          size="xs"
                        >
                          DCMTK command line tools
                        </Text>{" "}
                        to inspect DICOM headers locally.
                      </Text>
                    </Alert>
                  </Accordion.Panel>
                </Accordion.Item>

                <Accordion.Item value="preview">
                  <Accordion.Control
                    data-testid="overview-preview-toggle"
                    icon={<IconEye size={16} color="var(--mantine-color-blue-filled)" />}
                  >
                    <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                      1.5 Preview Import
                    </Title>
                  </Accordion.Control>
                  <Accordion.Panel>
                    <Text size="sm">
                      Review the temporary <code>Subject/Session/Run/Modality</code> paths. See{" "}
                      <strong>Configuration and admission checks</strong> for missing files,
                      duplicate destinations or incomplete settings before continuing.
                    </Text>
                  </Accordion.Panel>
                </Accordion.Item>

                <Accordion.Item value="execution">
                  <Accordion.Control
                    data-testid="overview-execution-toggle"
                    icon={<IconPlayerPlay size={16} color="var(--mantine-color-blue-filled)" />}
                  >
                    <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                      1.6 Run Import Module
                    </Title>
                  </Accordion.Control>
                  <Accordion.Panel>
                    <Text size="sm" mb="xs">
                      Choose a profile and subjects, then click <strong>Start Import</strong>. This
                      includes all visits per subject. Wait for verification, then check the Import
                      log and the counts of committed and failed subjects.
                    </Text>
                    <Text size="xs" c="dimmed" mb="xs">
                      Review the file list before replacing data. Replacement overwrites the
                      subject’s entire output in <code>rawdata/</code>, including older visits
                      missing from the new import. Processing results do not refresh automatically.
                    </Text>
                  </Accordion.Panel>
                </Accordion.Item>
              </Accordion>
            </Tabs.Panel>

            <Tabs.Panel value="bids" pt="xs">
              <Card withBorder p="md" radius="sm" data-testid="bids-direct-panel">
                <Title order={3} style={{ fontSize: "1.1rem" }} mb="xs">
                  Use Existing BIDS Images
                </Title>
                <Text size="sm" mb="md">
                  BIDS Review reads existing scans without conversion. Check for ASL NIfTI images in{" "}
                  <code>perf/</code>, applicable <code>*_asl.json</code> metadata and{" "}
                  <code>*_aslcontext.tsv</code> volume labels.
                </Text>

                <Stack gap="sm">
                  <Text size="sm">
                    Review <strong>Skipped subjects</strong> and give each acquisition group a
                    unique label. All runs in a visit must belong to one group. If they conflict,
                    check the source metadata.
                  </Text>
                  <Text size="sm">
                    Click <strong>Confirm and continue</strong> to save assignments and open
                    Parameters. After file changes, use <strong>Re-scan BIDS</strong> and confirm
                    again.
                  </Text>
                </Stack>
              </Card>
            </Tabs.Panel>
          </Tabs>
        </Stack>

        <Divider />

        {/* STEP 2: DEFINE DATA PARAMETERS */}
        <Stack gap="md" data-testid="section-parameters">
          <Group gap="xs">
            <ThemeIcon color="grape" size="lg" radius="xl">
              <IconAdjustments size={20} />
            </ThemeIcon>
            <Title order={2} component="h1">
              2. Define Data Parameters
            </Title>
          </Group>
          <Text size="sm">
            Accepted edits save in <code>project.easl</code>. The GUI writes{" "}
            <code>derivatives/ExploreASL/dataPar.json</code> when preparing a run. Edits during
            processing apply to the next run.
          </Text>

          <Accordion variant="separated" data-testid="parameters-accordion">
            <Accordion.Item value="options">
              <Accordion.Control
                data-testid="overview-options-toggle"
                icon={<IconRoute size={16} color="var(--mantine-color-grape-filled)" />}
              >
                <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                  2.1 Study, calibration & atlases
                </Title>
              </Accordion.Control>
              <Accordion.Panel>
                <Text size="sm" mb="xs">
                  Choose processing quality, the M0 calibration source and brain atlases to match
                  your protocol and analysis plan. Field hints are not saved values.
                </Text>
                <Text size="xs" c="dimmed">
                  Both On and Off override ExploreASL behavior. If prompted, review the proposed
                  settings before clicking <strong>Confirm missing switch choices</strong>.
                </Text>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="advanced">
              <Accordion.Control
                data-testid="overview-advanced-toggle"
                icon={<IconAdjustments size={16} color="var(--mantine-color-grape-filled)" />}
              >
                <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                  2.2 Processing & quantification
                </Title>
              </Accordion.Control>
              <Accordion.Panel>
                <Text size="sm" mb="xs">
                  Review the quantification model and ASL Processing options, including motion
                  correction. For background, see the{" "}
                  <Text
                    component="a"
                    href="https://pubmed.ncbi.nlm.nih.gov/24715426/"
                    data-testid="overview-asl-consensus-link"
                    target="_blank"
                    rel="noopener noreferrer"
                    c="blue"
                    size="sm"
                  >
                    ASL consensus paper
                  </Text>
                  .
                </Text>
                <Text size="xs" c="dimmed">
                  Use <strong>Show advanced</strong> within a panel for more controls. Enable{" "}
                  <strong>Show advanced parameter sections</strong> for Structural and Environment.
                </Text>
              </Accordion.Panel>
            </Accordion.Item>
          </Accordion>
        </Stack>

        <Divider />

        {/* STEP 3: PROCESS SUBJECTS & RUN POPULATION */}
        <Stack gap="md" data-testid="section-processing">
          <Group gap="xs">
            <ThemeIcon color="teal" size="lg" radius="xl">
              <IconBrain size={20} />
            </ThemeIcon>
            <Title order={2} component="h1">
              3. Process Images & Population Module
            </Title>
          </Group>
          <Text size="sm">
            Select visits under <strong>Subject / session selection</strong>. Choose an execution
            profile and worker count. Under <strong>What to process</strong>, select Structural, ASL
            or both. Click <strong>Start</strong>. If blocked, check{" "}
            <strong>Resolve before starting</strong>.
          </Text>
          <Text size="sm">
            Check <strong>View Errors</strong> or <strong>View Logs</strong> for incomplete results.
            Review existing results before running again, as they may be overwritten.
          </Text>

          <Accordion variant="separated" data-testid="processing-accordion">
            <Accordion.Item value="structural">
              <Accordion.Control
                data-testid="overview-structural-toggle"
                icon={<IconBrain size={16} color="var(--mantine-color-teal-filled)" />}
              >
                <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                  3.1 Structural Module (T1w)
                </Title>
              </Accordion.Control>
              <Accordion.Panel>
                <Text size="sm">
                  Check for a T1-weighted image at each selected visit. Structural uses it to
                  produce tissue maps and alignment information. Inspect available images with{" "}
                  <strong>View Report</strong>.
                </Text>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="asl">
              <Accordion.Control
                data-testid="overview-asl-toggle"
                icon={<IconPlayerPlay size={16} color="var(--mantine-color-teal-filled)" />}
              >
                <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                  3.2 ASL Module (Perfusion/CBF)
                </Title>
              </Accordion.Control>
              <Accordion.Panel>
                <Text size="sm">
                  To estimate cerebral blood flow (CBF), check each visit’s ASL images, metadata and
                  any separate M0 scan. Expand visits with multiple runs to check each run’s
                  progress.
                </Text>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="population">
              <Accordion.Control
                data-testid="overview-population-toggle"
                icon={<IconTags size={16} color="var(--mantine-color-teal-filled)" />}
              >
                <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                  3.3 Population Module (Group Stats & QC)
                </Title>
              </Accordion.Control>
              <Accordion.Panel>
                <Text size="sm" mb="xs">
                  Population analysis covers the study regardless of visit selection. It needs one
                  or more visits with Structural Complete and at least one Complete or Outdated ASL
                  run. Review outdated results before proceeding.
                </Text>
                <Text size="sm" mb="xs">
                  Clear Structural and ASL, select <strong>Enable population analysis</strong>, set
                  one worker and click Start.
                </Text>
                <Text size="xs" c="dimmed">
                  Completion unlocks Visualization and Manifest. Look for regional statistics under{" "}
                  <code>derivatives/ExploreASL/Population/Stats/</code>.
                </Text>
              </Accordion.Panel>
            </Accordion.Item>
          </Accordion>
        </Stack>

        <Divider />

        {/* STEP 4: INTERACTIVE DATASET VISUALIZATION */}
        <Stack gap="md" data-testid="section-visualization">
          <Group gap="xs">
            <ThemeIcon color="orange" size="lg" radius="xl">
              <IconChartDots size={20} />
            </ThemeIcon>
            <Title order={2} component="h1">
              4. Interactive Dataset Visualization
            </Title>
          </Group>
          <Text size="sm">
            Choose a <strong>Stats file</strong> under Population statistics. Check the statistic,
            tissue and atlas. One participant can contribute multiple rows.
          </Text>

          <Accordion variant="separated" data-testid="visualization-accordion">
            <Accordion.Item value="data-contract">
              <Accordion.Control
                data-testid="overview-data-contract-toggle"
                icon={<IconFileText size={16} color="var(--mantine-color-orange-filled)" />}
              >
                <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                  4.1 External Data and Column Types
                </Title>
              </Accordion.Control>
              <Accordion.Panel>
                <Text size="sm" mb="xs">
                  To add CSV, TSV or XLSX data, match keys for the subject, visit or run as
                  appropriate. Check <strong>Join Preview</strong> for duplicate or unmatched rows.
                </Text>
                <Text size="xs" c="dimmed">
                  Review inferred column types and category order. Use Ordinal for ordered
                  categories and Nominal for unordered groups.
                </Text>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="charts">
              <Accordion.Control
                data-testid="overview-charts-toggle"
                icon={<IconChartDots size={16} color="var(--mantine-color-orange-filled)" />}
              >
                <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                  4.2 Scatterplots & Swarmplots
                </Title>
              </Accordion.Control>
              <Accordion.Panel>
                <Text size="sm" mb="xs">
                  Choose a continuous Y-axis. With connections off, continuous X gives a scatterplot
                  and categorical X a swarmplot. Use <strong>Connect measurements by</strong> with
                  ordinal or continuous X to follow repeated measurements.
                </Text>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="webgl">
              <Accordion.Control
                data-testid="overview-webgl-toggle"
                icon={<IconBrain size={16} color="var(--mantine-color-orange-filled)" />}
              >
                <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                  4.3 Inspect and compare scans
                </Title>
              </Accordion.Control>
              <Accordion.Panel>
                <Text size="sm">
                  Click a point or use <strong>Find a scan</strong> to inspect available CBF slices.
                  Use <strong>Pin current</strong> and choose another point to compare maps. Linked
                  navigation does not register the images.
                </Text>
              </Accordion.Panel>
            </Accordion.Item>
          </Accordion>
        </Stack>

        <Divider />

        {/* STEP 5: PROJECT MANIFEST */}
        <Stack gap="md" data-testid="section-manifest">
          <Group gap="xs">
            <ThemeIcon color="teal" size="lg" radius="xl">
              <IconFileReport size={20} />
            </ThemeIcon>
            <Title order={2} component="h1">
              5. Project Manifest
            </Title>
          </Group>
          <Text size="sm">
            After Population completes, apply your study’s quality control (QC) criteria. A
            completed module does not mean a scan passed QC.
          </Text>

          <Alert
            color="teal"
            title="Why a Manifest?"
            icon={<IconFileReport size={18} />}
            data-testid="manifest-why-callout"
          >
            <Text size="sm">
              The manifest records acquisition settings, software and visit-level QC results.
              Re-running Population locks Manifest until the new run completes. Recheck any ratings
              marked Stale against the updated evidence.
            </Text>
          </Alert>

          <Accordion variant="separated" data-testid="manifest-accordion">
            <Accordion.Item value="qc-triage">
              <Accordion.Control
                data-testid="overview-qc-triage-toggle"
                icon={<IconListCheck size={16} color="var(--mantine-color-teal-filled)" />}
              >
                <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                  5.1 QC Selection: visits and ASL runs
                </Title>
              </Accordion.Control>
              <Accordion.Panel>
                <Text size="sm" mb="xs">
                  Use <strong>View Report</strong> to inspect images for the selected visit or ASL
                  run. Metrics and logs provide visit-level context. Rate each eligible visit and
                  each of its ASL runs independently as Pass or Fail. Every Fail needs a reason.
                </Text>
                <Text size="sm" mb="xs">
                  <strong>Neutral</strong> means a decision is missing. <strong>No Info</strong>{" "}
                  means the loaded QC metrics have no entry for that visit. Neither the visit nor
                  its runs need a rating in that case.
                </Text>
                <Text size="xs" c="dimmed">
                  Check each reviewer’s completion count before clicking Next. If reviewers
                  disagree, record a final verdict for each split decision in Verdict Resolution.
                </Text>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="manifest-sections">
              <Accordion.Control
                data-testid="overview-manifest-sections-toggle"
                icon={<IconFileReport size={16} color="var(--mantine-color-teal-filled)" />}
              >
                <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                  5.2 Review the manifest
                </Title>
              </Accordion.Control>
              <Accordion.Panel>
                <Text size="sm" mb="xs">
                  Check acquisition groups in <strong>Study Parameters</strong> and recorded
                  versions in <strong>Software Manifest</strong>. <strong>QC Summary</strong> uses
                  final visit verdicts. Inter-Rater Agreement, when shown, compares original visit
                  ratings. Run decisions do not change these statistics.
                </Text>
                <Text size="sm">
                  <strong>Pipeline Summary</strong> may include a Methods draft. Verify it against
                  the inputs, software and processing you used before publication.
                </Text>
              </Accordion.Panel>
            </Accordion.Item>

            <Accordion.Item value="manifest-export">
              <Accordion.Control
                data-testid="overview-manifest-export-toggle"
                icon={<IconFileText size={16} color="var(--mantine-color-teal-filled)" />}
              >
                <Title order={3} style={{ fontSize: "1rem" }} component="h2">
                  5.3 Export Formats
                </Title>
              </Accordion.Control>
              <Accordion.Panel>
                <Text size="sm" mb="xs">
                  In <strong>Preview & Export</strong>, choose <strong>Export Markdown</strong> for
                  editable text or <strong>Export HTML</strong> for a standalone page.
                </Text>
                <Text size="sm" mb="xs">
                  <strong>Export ratings…</strong> saves a separate CSV or TSV table. Each visit
                  (blank Run) is followed by one row per ASL run. Original ratings and final
                  verdicts are separate. Use the manifest for summary statistics.
                </Text>
                <Alert
                  color="teal"
                  title="Review before sharing"
                  variant="light"
                  icon={<IconHelpCircle size={16} />}
                  mt="xs"
                >
                  <Text size="xs">
                    Check exports for sensitive group labels, participant IDs, scan paths and
                    reviewer comments. Redact sensitive details before sharing.
                  </Text>
                </Alert>
              </Accordion.Panel>
            </Accordion.Item>
          </Accordion>
        </Stack>
      </Stack>
    </Stack>
  );
}
