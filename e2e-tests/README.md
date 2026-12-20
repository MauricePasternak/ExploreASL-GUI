# Native end-to-end tests

WebdriverIO drives a compiled Tauri window through `tauri-driver`. The default
tests use a temporary project with simulated review data. They need no MATLAB,
ExploreASL installation or study download. [Real processing](#opt-in-real-analysis-linux)
requires a separate command and a compatible container image.

For smaller checks, see [Verify without MATLAB](../CONTRIBUTING.md#verify-without-matlab)
and the [synthetic BIDS fixture](../test/fixtures/bids-inheritance/README.md).

## Run the default tests locally

Use the [desktop build prerequisites](../CONTRIBUTING.md#run-the-desktop-app):
Node.js 22.x (at least 22.22.2), pnpm 12.16.1, stable Rust/Cargo and Tauri v2
platform dependencies. On Linux, install WebKitGTK WebDriver (`webkit2gtk-driver`
on Ubuntu 24.04, `webkitgtk-webdriver` on Ubuntu 26.04) and provide an X11 display.
The driver selects X11 even on Wayland.
Keep `127.0.0.1:4444` free. Run all commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm --dir e2e-tests install --frozen-lockfile
cargo install tauri-driver --locked
pnpm test:e2e:unit
pnpm typecheck:e2e
pnpm test:e2e
```

On headless Linux, replace the last command with
`xvfb-run -a dbus-run-session -- pnpm test:e2e`. Install Xvfb and D-Bus for
this command. A private D-Bus session avoids conflicts with an open desktop app.

**Expected result:** the [landing tests](test/specs/landing.e2e.ts) find the
ExploreASL title and **Open Settings**. The [disagreement test](test/specs/manifest-resolution.e2e.ts)
opens **Verdict Resolution** with three rows. One visit is already resolved.
The `sub-02` visit and its second run are pending, so preview is disabled.
Bulk resolution changes both to **Resolved**, shows **All disagreements resolved**
and allows the test to open the manifest preview. The preview shows 33% initial
agreement (one of three visits). The test then saves a TSV and checks the
original and final ratings for three visits and four ASL runs.

The [test helper](test/support/application.ts) and [test-only bridge](../src/e2e/bridge.ts)
seed reviewer decisions, QC values and completed processing state. This checks
the review controls. It neither runs ExploreASL nor validates scientific results.

### Builds and diagnostics

`pnpm test:e2e` builds a debug app with `VITE_E2E=1` and no installer.
To reuse a build, run the first command once and repeat the second:

```sh
VITE_E2E=1 pnpm tauri build --debug --no-bundle
E2E_SKIP_BUILD=1 pnpm test:e2e
```

`E2E_SKIP_BUILD=1` requires an existing E2E build. Leave `VITE_E2E` unset
for production. Check that the production bundle excludes bridge and fixture
markers with `pnpm build && pnpm check:e2e-bundle`.

- `E2E_APP_PATH` overrides the debug app in `src-tauri/target/debug/`.
- `E2E_TAURI_DRIVER` overrides driver lookup on `PATH` and in Cargo's `bin` directory.
- `E2E_ARTIFACT_DIR` overrides `e2e-tests/artifacts/`. For startup failures,
  check the WebdriverIO logs and `tauri-driver-<worker-pid>.log`. Failed tests
  with a live session also capture a screenshot, page HTML and JSON diagnostics.

## Opt-in real analysis (Linux)

**The custom beta SIF used for the local result below has no public download
URL.** The public dataset alone is insufficient. Obtain a compatible compiled
ExploreASL image and its trusted SHA-256 separately. The image must contain
`run_xASL_latest.sh` and `VERSION_*` under `/opt/xasl/xASL_latest/`, plus
MATLAB Runtime at `/opt/mcr/v97/`. No licensed MATLAB or compiler is launched.

Use the dependencies above, working host Apptainer, enough RAM and disk for
the runtime and processing, and network access for missing inputs. Run on the
host, outside the `native_gui` Bubblewrap sandbox. Do not relax sandbox or
host security to enable Apptainer.

Replace the absolute path below. The checksum shown is **only** for the
historical beta image. For another compatible image use its own SHA-256.

```sh
E2E_SIF_PATH=/absolute/path/to/compiled-exploreasl.sif \
E2E_SIF_SHA256=ca88e7a7bf1eef259f05f5ed9894f7b7b9a03329217e499c486fdbaa24de6bf4 \
xvfb-run -a dbus-run-session -- pnpm test:e2e:full-analysis
```

Optionally set `E2E_APPTAINER_PATH` to override `apptainer` in the GUI
profile and `E2E_ANALYSIS_DATASET` to a read-only local `ds003151` root.
The [runner](run-full-analysis.ts) verifies the SIF before building or fetching
data. The same `E2E_SKIP_BUILD=1` option applies.

### Public inputs and workflow

The [input list and hashes](test/support/full-analysis-fixture.ts) pin ten
files from [OpenNeuro ds003151, release 2.0.1](https://openneuro.org/datasets/ds003151/versions/2.0.1)
(CC0). Metadata come from commit `8e9c27bfceeedbd9ab814a08272d5ed1782f221d`;
the four images (~31 MiB) come from OpenNeuro S3 and were checked against
the pinned git-annex MD5E keys. Local files are copied, never linked. Missing
files are downloaded. A size or SHA-256 mismatch fails the run.

The subset includes the root description and README, plus `ses-hormoneabsent`
for `sub-170` and `sub-172`. Each visit has one T1w image, one PASL series
(M0 followed by 44 label/control pairs), ASL JSON and a context file. The GUI
generates participant data for the subset. Different slice timings produce
two metadata groups.

The [full test](test/full-analysis/full-analysis.e2e.ts) configures Apptainer
in the GUI, creates a fresh BIDS project, reviews both groups and selects
low-quality mode, the Total atlas and `separate_scan` calibration. Source
`M0Type: Included` stays intact: BIDS2Legacy extracts `M0.nii` before ASL
processing. Quantification stays enabled. No processing state is seeded.

Structural and ASL run with one worker, then Population runs separately.
The test checks acknowledged completion, GUI status, fresh module locks,
readable CBF and Population NIfTIs, QC JSON, the Population mean template and
Total ROI statistics for both subjects. The timeout is 90 minutes per processing
wait and 95 minutes for the entire test case.

The runner isolates `HOME`, XDG directories, temporary files, Apptainer and
runtime caches before starting WebdriverIO. It binds the isolated home via
`APPTAINER_HOME` and uses a temporary working directory to avoid automatically
mounting the checkout. It prints both the runtime directory and the project
directory (`e2e-tests/artifacts/full-analysis-*` by default). Both persist
after the run, including settings and logs. Teardown requests **Stop** if
available and attempts to close the project. After interruption, check that
workers have exited before deleting either directory.

### Historical local result and scientific limits

On **2026-11-06**, one local test passed in **16 min 42.8 s** (16 min 44 s
including startup and teardown). Both runs completed with zero failed workers
across four Structural/ASL targets and one Population target. The output checks
passed. After Population, all four subject-module cells still showed **Complete**,
with **2 of 2 sessions ready** and Population complete. All ten inputs remained
byte-identical and both groups retained `BolusCutOffTechnique: "PICORE"`.

This measures execution and output readability. There is no CBF reference
range or numerical equivalence check. Low-quality mode does not qualify a
clinical or research protocol. In that run:

- `RepetitionTime` and `RepetitionTimePreparation` both equaled 4 s. That
  does not establish correct PASL bolus timing or calibration.
- The engine inferred the readout from `PulseSequenceType: "ASL"`, warned of
  inconsistent slice timings, assumed zero background-suppression pulses
  for 2D despite the suppression flag and applied a Siemens factor-10 M0 correction.
- Visual QC flagged high intensities in the `sub-172` SNR image.

These findings need separate scientific review. Included M0 also avoids the
compiled engine's `path_intended_for` parser failure with separate M0 in
[Penn LEAD](../docs/tutorials/penn-lead/processing.md).

## CI coverage

The [CI workflow](../.github/workflows/ci.yml) checks the production frontend
bundle for test-only markers. The separate native job runs helper tests,
typechecking and the default suite on Ubuntu. It builds once with `VITE_E2E=1`, runs
`xvfb-run -a env E2E_SKIP_BUILD=1 pnpm test:e2e` and uploads diagnostics on failure.
Push and pull request runs do not fetch analysis data or run the engine.

Full analysis requires a manual **CI** dispatch with `full_analysis=true`,
an accessible HTTPS `sif_url` and its `sif_sha256`. The job installs Apptainer,
checks the download, reuses the E2E build and uploads project outputs and
diagnostics, excluding runtime caches. Missing or invalid inputs fail the job.
Hosted full analysis has not been exercised. It depends on image availability,
compatibility and runner capacity.
