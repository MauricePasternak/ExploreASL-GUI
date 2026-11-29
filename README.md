<div id="top"></div>

<div align="center">
  <img src="src-tauri/icons/easl_gui_logo.png" alt="ExploreASL GUI Logo" width="120" height="120" />

  <h1>ExploreASL GUI</h1>
  <p><strong>A modern, cross-platform desktop interface for Arterial Spin Labeling MRI analysis</strong></p>
  <p><em>From scanner to publication — powered by <a href="https://exploreasl.github.io/Documentation/latest/">ExploreASL</a></em></p>

  <br />

  <!-- Badges -->

[![GitHub release (latest by date)](https://img.shields.io/github/v/release/MauricePasternak/ExploreASL-GUI?style=for-the-badge&label=Release&color=2d6a9f)](https://github.com/MauricePasternak/ExploreASL-GUI/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/MauricePasternak/ExploreASL-GUI/ci.yml?style=for-the-badge&label=CI&logo=github-actions&logoColor=white)](https://github.com/MauricePasternak/ExploreASL-GUI/actions)
[![Issues](https://img.shields.io/github/issues/MauricePasternak/ExploreASL-GUI?style=for-the-badge&logo=github&color=e05d44)](https://github.com/MauricePasternak/ExploreASL-GUI/issues)
[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg?style=for-the-badge)](LICENSE)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8D8?style=for-the-badge&logo=tauri&logoColor=white)](https://v2.tauri.app/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

<br /><br />

<a href="https://github.com/MauricePasternak/ExploreASL-GUI/issues/new?labels=bug&template=bug_report.md">🐛 Report Bug</a>
·
<a href="https://github.com/MauricePasternak/ExploreASL-GUI/issues/new?labels=enhancement&template=feature_request.md">✨ Request Feature</a>
·
<a href="https://github.com/MauricePasternak/ExploreASL-GUI/releases">📦 Download</a>

</div>

---

> [!NOTE]
> This is a **complete rewrite** of the original [ExploreASL GUI (Electron)](https://github.com/MauricePasternak/ExploreASL-GUI/tree/electron-v1), rebuilt from the ground up using **Tauri v2**. It is lighter, faster, more secure, and ships native OS binaries instead of Electron's bundled Chromium runtime.

---

<details open>
<summary><strong>📋 Table of Contents</strong></summary>

1. [About The Project](#-about-the-project)
2. [Built With](#-built-with)
3. [Prerequisites](#-prerequisites)
4. [Installation](#-installation)
5. [Workflow](#-workflow)
6. [Developer Setup](#-developer-setup)
7. [Testing](#-testing)
8. [Roadmap](#-roadmap)
9. [Releases and Updates](#-releases-and-updates)
10. [Contributing](#-contributing)
11. [License](#-license)
12. [Acknowledgments](#-acknowledgments)

</details>

---

## 🧠 About The Project

**ExploreASL GUI** provides a friendly, modern desktop interface around the [ExploreASL](https://exploreasl.github.io/Documentation/latest/) MATLAB pipeline for processing Arterial Spin Labeling (ASL) MRI data. Whether you are a clinical researcher with dozens of subjects or a methods developer fine-tuning pipeline parameters, this GUI guides you through the entire analysis lifecycle without requiring you to write a single line of MATLAB.

### Key Capabilities

| Feature                        | Description                                                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| 📂 **Dataset Import**          | Organize raw DICOM/NIfTI data into [BIDS](https://bids.neuroimaging.io/) format using a flexible source-data staging tree |
| 🔍 **Metadata Configuration**  | Define ASL sidecar JSON fields (labelling type, PLD, etc.) with per-scan override groups during import                    |
| ⚙️ **Parameter Configuration** | Configure ExploreASL processing parameters (`dataPar.json`) through structured forms with basic/advanced field toggles    |
| ▶️ **Pipeline Execution**      | Select subjects and modules (Structural / ASL / Population) with real-time progress tracking via `.status` lock files     |
| 📊 **Results Visualization**   | Explore population statistics via scatter/swarm plots and inspect subject-level qCBF NIfTI volumes interactively          |
| 🔄 **Selective Re-run**        | Re-process specific subjects or modules; stale locks, status files, and logs are cleaned automatically before each run    |

---

## 🛠 Built With

| Layer                 | Technology                                                                                    |
| --------------------- | --------------------------------------------------------------------------------------------- |
| **Desktop shell**     | [Tauri v2](https://v2.tauri.app/) (Rust backend, WebView2 / WebKit frontend)                  |
| **UI Framework**      | [React 19](https://react.dev/) + [TypeScript 7](https://www.typescriptlang.org/)              |
| **Component Library** | [Mantine 9](https://mantine.dev/)                                                             |
| **State Management**  | [Zustand 5](https://zustand-demo.pmnd.rs/)                                                    |
| **Schema Validation** | Rust Serde for project configuration; [Zod 4](https://zod.dev/) for form drafts and other IPC |
| **Routing**           | [React Router 8](https://reactrouter.com/)                                                    |
| **Forms**             | [React Hook Form 7](https://react-hook-form.com/)                                             |
| **Build Tool**        | [Vite 8](https://vitejs.dev/)                                                                 |
| **Testing**           | [Vitest 5](https://vitest.dev/) + [Testing Library](https://testing-library.com/)             |

<p align="right">(<a href="#top">back to top</a>)</p>

---

## 📋 Prerequisites

For a MATLAB execution profile, install MATLAB and ExploreASL separately:

| Dependency     | Version                                                                            | Link                                                                         |
| -------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **MATLAB**     | R2019a or later                                                                    | [mathworks.com/downloads](https://www.mathworks.com/downloads/)              |
| **ExploreASL** | Choose a release or commit compatible with your analysis; record its exact version | [github.com/ExploreASL/ExploreASL](https://github.com/ExploreASL/ExploreASL) |

> [!NOTE]
> **Execution Profiles** support MATLAB installations and Apptainer/Singularity with a compatible ExploreASL `.sif` image. The container profile uses the runtime inside the image rather than a local MATLAB installation. Profile validation does not establish scientific compatibility for every engine version or dataset.

### Platform Dependencies (for running from source only)

| Dependency                                                        | Notes                                                          |
| ----------------------------------------------------------------- | -------------------------------------------------------------- |
| [Rust toolchain](https://rustup.rs/)                              | Current stable toolchain (Rust 2024 edition)                   |
| [Node.js](https://nodejs.org/)                                    | Node 22 LTS, ≥ 22.13.0                                         |
| [pnpm](https://pnpm.io/)                                          | 12.16.1 (pinned in `package.json`)                             |
| [Tauri v2 system deps](https://v2.tauri.app/start/prerequisites/) | Platform-specific (WebView2 on Windows, WebKit on Linux/macOS) |

<p align="right">(<a href="#top">back to top</a>)</p>

---

## 📦 Installation

### Download a Pre-built Release _(recommended for end users)_

Head to the [**Releases**](https://github.com/MauricePasternak/ExploreASL-GUI/releases) page and download the installer for your operating system.

#### 🪟 Windows

Double-click the `.msi` installer. The app will be installed silently and a Start Menu shortcut will be created.

#### 🐧 Linux

```bash
sudo apt install ./exploreasl-gui_<version>_amd64.deb
```

After installation, type `exploreasl` in your application launcher.

#### 🍎 macOS

Open the `.dmg` and drag the application bundle to your Applications folder.

> [!WARNING]
> The application is currently unsigned. On first launch macOS will display an "unidentified developer" warning. Go to **System Settings → Privacy & Security** and click **"Open Anyway"** to authorize the app.

<p align="right">(<a href="#top">back to top</a>)</p>

---

## 🔧 Setting Up MATLAB & ExploreASL

The following steps configure the MATLAB backend. An Apptainer profile instead requires Apptainer/Singularity and a compatible ExploreASL `.sif` image.

> [!TIP]
> The ExploreASL team maintains a detailed installation tutorial with screenshots: [exploreasl.github.io/Documentation/latest/Tutorials-Install](https://exploreasl.github.io/Documentation/latest/Tutorials-Install/)

### Step 1 — Install MATLAB

1. Go to [mathworks.com/downloads](https://www.mathworks.com/downloads/) and sign in with your MathWorks account. If you do not have one, your institution may provide a campus license — check with your IT or licensing department.
2. Download the MATLAB installer for your operating system (Windows, macOS, or Linux).
3. Run the installer. When prompted, select **R2019a or later** (R2023b or newer recommended). You do not need any additional toolboxes for ExploreASL.
4. Complete the installation and launch MATLAB once to confirm it opens without errors.

> [!TIP]
> Already have MATLAB installed? Check its version by typing `version` in the command window, and verify compatibility with your selected ExploreASL release.

### Step 2 — Install ExploreASL from GitHub

ExploreASL is a free, open-source MATLAB toolbox. You obtain it by downloading or cloning it from GitHub.

#### Option A — Download the ZIP (no Git required)

1. Go to [github.com/ExploreASL/ExploreASL](https://github.com/ExploreASL/ExploreASL).
2. Use the branch/tag dropdown to select the release or commit intended for your analysis. If testing development code, select **develop** and record its commit.
3. Click the green **<> Code** button, then select **Download ZIP**.
4. Extract the ZIP file:
   - **Windows:** Right-click the downloaded `.zip` file and select **Extract All…**, then click **Extract**. Move the extracted folder to a location like `C:\ExploreASL`.
   - **macOS:** Double-click the `.zip` file (Safari extracts it automatically). Move the resulting folder to a location like your home folder (the folder with your username).
   - **Linux:** Right-click the `.zip` file and select **Extract Here**, or run `unzip ExploreASL-develop.zip` in a terminal. Move the folder to a location like `/home/your-username/ExploreASL`.

> [!WARNING]
> Do not place ExploreASL inside a cloud-synced folder (OneDrive, Dropbox, Google Drive, iCloud). Cloud sync can corrupt files during processing. If your Desktop or Documents folder is synced to the cloud, choose a different location such as `C:\ExploreASL` on Windows.

> [!IMPORTANT]
> Once you have configured the GUI to use this folder, do not move or rename it. The GUI remembers the path and will need to be updated if the folder is relocated.

#### Option B — Clone with Git

If you are comfortable with the command line:

```bash
git clone --branch develop https://github.com/ExploreASL/ExploreASL.git
```

This clones the current `develop` branch. Record its commit (`git -C ExploreASL rev-parse HEAD`) before validation or analysis; a moving branch is not a pinned software version.

### Step 3 — Configure Execution Profiles

Instead of a single global path, ExploreASL GUI uses **Execution Profiles** to manage how the ExploreASL pipeline is run. This allows you to configure multiple installations or execution methods and switch between them.

1. **Onboarding:** When launching the app with no configured profiles, a welcome card is shown blocking project actions. Click **Open Settings** to set up your first profile.
2. **Add Profile:** In global Settings under **Execution Profiles**, click **Add Profile** and choose **MATLAB** for these instructions. **Apptainer** is also available.
3. **Paths Configuration:**
   - **MATLAB Path:** Enter the path to the MATLAB executable (e.g. `/usr/local/MATLAB/R2024b/bin/matlab` on Linux/macOS or `C:\Program Files\MATLAB\R2024b\bin\matlab.exe` on Windows). You can click **Detect MATLAB** to search your system automatically or **Browse** to choose it manually.
   - **ExploreASL Path:** Browse to the folder where you extracted or cloned ExploreASL in Step 2 (containing `ExploreASL.m`).
4. **Validation:** Click **Save Profile**. The GUI checks the MATLAB executable path, confirms `ExploreASL.m` exists, and reads the ExploreASL version. This path check does not launch MATLAB or test license availability.

You can add multiple profiles and switch between them from the dropdown selectors on the Import and Processing pages.

> [!NOTE]
> If you are in a hospital or institutional environment, your IT department may restrict running unsigned software or limit MATLAB network licensing. Contact your IT support if you encounter permission or licensing errors.

<p align="right">(<a href="#top">back to top</a>)</p>

---

## 🔄 Workflow

Start with the [ExploreASL GUI documentation](docs/index.md) for the GUI guide and tutorials for DICOM and BIDS import.

To preview the site, run `uvx mkdocs@2.0.dev6 serve` from the repository root. Open [the homepage](http://127.0.0.1:8080/) or go straight to the [DICOM tutorial](http://127.0.0.1:8080/tutorials/dicom/). Website addresses end in `/`, not `.md`. Refresh to see edits. If you add or rename a page, restart the preview server.

To build the static site in `site/`, run `uvx mkdocs@2.0.dev6 build`.

### Project configuration and saving

Projects use readable JSON in `<project_root>/project.easl` with integer `schemaVersion: 2`.
Schema 1 and legacy application-version envelopes are rejected without migration or file changes.
Create a new project for this build; retain older files with their matching build. Version-2 files
are not converted for older builds.

Rust owns defaults, validation, accepted edits, serialization, and execution results. React uses
generated TypeScript types, one display cache, and unfinished form drafts. Successful import
configuration is an ordinary JSON object (or `null` before success), not compressed data. Review
verdicts are indexed by reviewer ID even with one reviewer.

Accepted edits autosave after two seconds without another accepted edit, on every page. Save,
the save shortcut, phase changes, run submission, project replacement, and ordinary close flush
pending edits through the same writer. Invalid drafts block flushing; save failures retain unsaved
state and visible retry guidance. Correct the field or storage problem and retry Save. There is no
ordinary discard-and-leave path; active execution still requires abort confirmation.

Opening current configuration is read-only unless separately required native recovery or result
reconciliation runs. A missing or malformed primary can offer a valid current backup only with
consent; opening that backup does not immediately rewrite the primary. A later edit or flush repairs
it while preserving the recovery backup. Unsupported schemas and permission errors do not fall back.
Configuration, `project.easl.bak`, save candidates, and setup journals remain project-local. Setup
recovery checks only the selected root, not a global application-data registry; prior transaction
recovery is disclosed before new setup preflight. Global settings and recent paths remain app-local.
Workers use separate execution records; native results persist before exact-run acknowledgement.

Opening, setup planning, and creation still require a valid execution profile. Profile validation
timing and scientific execution checks are unchanged.

ExploreASL GUI follows this analysis workflow:

```
Raw DICOM / NIfTI
        │
        ▼
┌─────────────────────────────────────────────────────────┐
│  Import Module                                          │
│  Ingest → Tokenize → Resolve Aliases → Metadata → Run   │
│  Stage source data into BIDS with configured sidecars   │
└───────────────────────┬─────────────────────────────────┘
                        │
                        ▼
┌─────────────────────────────────────────────────────────┐
│  Parameters Module                                      │
│  Configure dataPar.json (Structural, ASL, Population)   │
└───────────────────────┬─────────────────────────────────┘
                        │
                        ▼
┌─────────────────────────────────────────────────────────┐
│  Processing Module                                      │
│  Select subjects → Run modules → Monitor progress       │
└───────────────────────┬─────────────────────────────────┘
                        │
                        ▼
┌─────────────────────────────────────────────────────────┐
│  Visualization Module                                   │
│  Scatter/swarm plots of ROI stats + NIfTI volume viewer │
└─────────────────────────────────────────────────────────┘
                        │
                        ▼
┌─────────────────────────────────────────────────────────┐
│  Manifest Module                                        │
│  QC triage (Pass/Fail) → Preview → Export methods doc   │
└─────────────────────────────────────────────────────────┘
```

### Import Dataset

ExploreASL GUI supports two different pathways to import your dataset, depending on the format of your raw files:

#### Pathway A: DICOM Import Wizard (default)

Use this if you have raw scanner DICOM files. The wizard walks you through five sub-steps:

1. **Ingest DICOMs** — Select your source directory and scan for DICOM files, with optional subfolder grouping
2. **Tokenize Paths** — Map folder hierarchy levels to BIDS identifiers (Subject / Session / Run / Modality)
3. **Resolve Aliases** — Rename subjects, order sessions/runs, and map raw scan labels to BIDS modality types
4. **Acquisition Metadata** — Configure ASL-specific parameters (labelling type, PLD, labelling duration) with per-scan overrides
5. **Preview & Run** — Review the staging layout and `dataPar.json`, then execute the import via dcm2niix

#### Pathway B: Use Existing BIDS Images

Use this if you already have a BIDS-compliant dataset (containing NIfTI images, sidecar `.json` metadata, and `_aslcontext.tsv` files).

1. Select the BIDS folder during project creation.
2. Choose **Use existing BIDS images** in the setup dialog. Review the setup information, then select **Create project**. No DICOM conversion is needed; existing images remain unchanged during setup. Exact file changes are available under **Technical details: planned file changes**.
3. This opens the **BIDS Review Panel**, which automatically scans all subject sidecars, groups scans with matching acquisition parameters, and flags any skipped subjects (e.g. subjects with missing/unparseable files).
4. Assign group labels and click **Confirm** to populate project mappings and transition directly to pipeline parameters configuration.

### Configure Global Project Data Parameters

Configure the ExploreASL `dataPar.json` through structured forms covering Structural, ASL, Population, and Atlas settings. Basic fields are shown by default; advanced fields are revealed per section.

Scalar switches are explicit On/Off processing overrides, not inherited ExploreASL defaults. New projects save these choices immediately: PVC starts Off; other switches keep their displayed initial choices. This GUI policy is not a claim of scientific suitability. Selectors, numeric inputs and arrays remain optional. Existing sparse projects open and save unchanged; review the proposed switches in Parameters and select **Confirm missing switch choices** before processing. Confirmation retains every existing explicit setting. Legacy VABY discovery and ATT inference flags retain checkout-specific limitations described in their help.

### Processing Pipeline Execution

Select the subjects and pipeline modules (Structural / ASL / Population) you want to process. The GUI spawns MATLAB worker processes and tracks progress via ExploreASL's `.status` lock files, showing per-subject step completion in real time.

### Visualize Results

Load population-level statistics TSV files and explore data via scatter and swarm plots. Click any data point to load the corresponding subject's qCBF NIfTI volume in an interactive 3D viewer.

### Project Manifest

After the Population pipeline completes, review per-subject QC metrics (ASL coverage, spatial CoV, motion, motion exclusion) and assign Pass / Fail verdicts with reasons. Stale detection flags verdicts set before the latest Population re-run. Export a self-contained Markdown or HTML document with per-group study parameters, software versions, QC summary statistics, and auto-generated methods paragraphs with full citations — ready for a paper's methods section or supplementary materials.

<p align="right">(<a href="#top">back to top</a>)</p>

---

## 💻 Developer Setup

```bash
# 1. Clone the repository
git clone https://github.com/MauricePasternak/ExploreASL-GUI.git
cd ExploreASL-GUI

# 2. Install JavaScript dependencies
pnpm install

# 3. Start the development server (hot-reload, browser preview at http://localhost:1420)
pnpm dev

# 4. Start the full Tauri development app (requires a desktop environment)
pnpm tauri dev
```

> [!TIP]
> `pnpm dev` serves the frontend at `http://localhost:1420`, but native APIs are not mocked there. Use `pnpm tauri dev` for application workflows requiring settings, filesystem access, dialogs, or execution. Vitest tests provide their own Tauri mocks.

OpenSpec checks (`pnpm spec:validate` and `pnpm spec:doctor`) require OpenSpec 2 installed globally: `npm install --global @fission-ai/openspec@2`.

### Typed native commands

Rust command definitions are the source of truth for application IPC. Tauri Specta
generates `src/generated/bindings.ts`; frontend code uses `commands` from
`src/lib/ipc.ts`, not raw `invoke` or a handwritten command map. Official Tauri
plugin functions and event subscriptions remain unchanged.

Use generated `_Serialize` types for received data and display caches, and
`_Deserialize` types for request payloads when their Serde shapes differ. Bare
type aliases can include both shapes. Integer fields retain existing JSON-number
encoding and JavaScript's existing precision limits; no new numeric wrappers or
range checks are added.

After changing a command or its exposed Rust types:

```bash
pnpm bindings:generate
pnpm typecheck
```

`pnpm bindings:check` rejects stale generated files without rewriting them.
Generation is explicit; starting the application or running backend tests does
not update source files. Tauri Specta and Specta use pinned prerelease versions;
update them together and regenerate bindings when upgrading.

Fallible commands return a discriminated result: `{ status: "ok", data }` or
`{ status: "error", error }`. Application errors contain `message` and `details`
strings, retaining domain fields such as storage categories and validation issues.
Use the typed error result for recovery decisions. Framework failures and malformed
rejections throw JavaScript errors instead of masquerading as application errors.
Generated types do not replace runtime validation of external files, form input,
or execution identities.

### Project Structure

```
ExploreASL_GUI/
├── src/                    # React frontend (TypeScript)
│   ├── components/         # Reusable UI components
│   ├── pages/              # Route-level page components
│   ├── stores/             # Zustand state stores
│   ├── lib/                # Utilities, schemas, debug tools
│   └── test/               # Test setup & mocks
├── src-tauri/              # Rust backend (Tauri)
│   ├── src/                # Rust source files
│   └── icons/              # Application icons
├── openspec/               # Feature specs (authoritative)
│   └── specs/              # Canonical specifications
├── e2e-tests/              # End-to-end tests (WebdriverIO + tauri-driver)
└── test/                   # Test data & datasets
```

### Project State

- **Project file:** `<root>/project.easl` — JSON file storing the current project state
- **Global settings:** Stored via `@tauri-apps/plugin-store` (`settings.json`) in the OS app data directory
- **Dev logs:** `<OS temp dir>/exploreasl-gui-logs/dev.log` (uses `std::env::temp_dir()`, e.g. `/tmp` on Linux, `%TEMP%` on Windows)

<p align="right">(<a href="#top">back to top</a>)</p>

---

## 🧪 Testing

```bash
# Run all unit tests (frontend Vitest + backend Cargo)
pnpm test

# Run frontend unit tests only
pnpm test:frontend

# Run backend Rust tests only
pnpm test:backend

# Run frontend unit tests in watch mode
pnpm test:watch

# Run end-to-end tests (requires a debug build at src-tauri/target/debug/exploreasl_gui)
pnpm test:e2e
```

Unit tests cover schemas, Zustand stores, and utility functions. Component tests cover critical UI paths. E2E tests drive the native Tauri window via `tauri-driver` + WebdriverIO.

<p align="right">(<a href="#top">back to top</a>)</p>

---

## 🗺 Roadmap

- [x] Core project scaffolding (Tauri v2 + React + Mantine)
- [x] Dataset import with BIDS staging tree
- [x] ASL metadata configuration with per-scan overrides
- [x] Processing parameter configuration (`dataPar.json`)
- [x] Pipeline execution with real-time progress tracking
- [x] Results visualization (population stats + NIfTI viewer)
- [x] Project manifest export
- [x] Import BIDS-ready datasets
- [x] Auto-update support
- [ ] Scientific validation of Apptainer execution workflows
- [x] Multi-reviewer manifest review workflow
- [ ] Documentation site

See [open issues](https://github.com/MauricePasternak/ExploreASL-GUI/issues) for a full list of planned features and known bugs.

<p align="right">(<a href="#top">back to top</a>)</p>

---

## 📦 Releases and Updates

Published releases provide signed auto-updates for Linux x64 (AppImage), Windows x64 (NSIS), and macOS aarch64/x86_64. The app checks once at production startup and verifies each updater artifact with the embedded Tauri public key.

### Release procedure

1. Set the same valid semver in `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml`.
2. Confirm GitHub secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, plus repository variable `TAURI_UPDATER_PUBKEY`, exist. Never commit or print the private key.
3. Run the manual **Release** workflow. It creates a draft, or reuses an unpublished draft from a failed run, builds Linux x64 `.deb` + AppImage, Windows x64 MSI + NSIS, and macOS arm64 + Intel artifacts, then uploads signed updater metadata.
4. Review and publish the draft. For the first updater-enabled baseline release, install each platform artifact manually. For the next version, smoke-test an in-app update from that baseline before publishing broadly.

Tauri updater signatures prove artifact integrity; they do not replace OS distribution signing. macOS bundles use ad-hoc signing (`-`), so Gatekeeper still shows an unidentified-developer warning without an Apple Developer certificate/notarization. Windows has no Authenticode signing configured.

<p align="right">(<a href="#top">back to top</a>)</p>

---

## 🤝 Contributing

Contributions are what make the open-source community such an amazing place to learn, inspire, and create. Any contributions you make are **greatly appreciated**.

1. Fork the repository
2. Switch to the develop branch (`git checkout develop`)
3. Create your feature branch (`git checkout -b feature/AmazingFeature`)
4. Commit your changes using [Conventional Commits](https://www.conventionalcommits.org/) (e.g. `feat: add CBF viewer`)
5. Push to the branch (`git push origin feature/AmazingFeature`)
6. Open a Pull Request
7. Apply appropriate labels to your Pull Request (e.g., `enhancement`, `bug`, `documentation`) so that the automated release notes classify the changes correctly.

Please read the [AGENTS.md](AGENTS.md) file for coding conventions, testing requirements, and agent guidelines before contributing.

<p align="right">(<a href="#top">back to top</a>)</p>

---

## 📄 License

Distributed under the Apache License 2.0. See [`LICENSE`](LICENSE) for more information.

<p align="right">(<a href="#top">back to top</a>)</p>

---

## 🙏 Acknowledgments

### ExploreASL Team

This GUI is built around [ExploreASL](https://exploreasl.github.io/Documentation/latest/), an open-source MATLAB/SPM-based pipeline for ASL MRI data analysis, developed and maintained by the ExploreASL community. Please cite the ExploreASL paper if you use this software in your research:

> Mutsaerts, H.J.M.M., et al. (2020). _ExploreASL: An image processing pipeline for multi-center ASL perfusion MRI studies._ NeuroImage, 219, 117031. https://doi.org/10.1016/j.neuroimage.2020.117031

### Previous Version

The original Electron-based ExploreASL GUI is preserved at [MauricePasternak/ExploreASL-GUI (electron-v1 branch)](https://github.com/MauricePasternak/ExploreASL-GUI/tree/electron-v1). This Tauri v2 rewrite supersedes it with a significantly smaller binary footprint, improved security, and a modernized tech stack.

### Built With Open Source

- [Tauri](https://v2.tauri.app/) — Cross-platform desktop framework
- [Mantine](https://mantine.dev/) — React component library
- [ExploreASL](https://github.com/ExploreASL/ExploreASL) — The underlying pipeline

<p align="right">(<a href="#top">back to top</a>)</p>
