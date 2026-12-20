# Synthetic ASL inheritance fixture

This [CC0 dataset](dataset_description.json) contains two synthetic ASL scans
and no patient data. Use it to check which metadata the GUI reads when files
at several levels of a BIDS dataset describe the same scan.

## Check inheritance without MATLAB

Follow the [Rust and Tauri prerequisites](../../../CONTRIBUTING.md#run-the-desktop-app).
From the repository root, run this [native test](../../../src-tauri/src/bids/tests/commands.rs).
It needs no execution profile or running GUI.

```sh
cargo test --locked --manifest-path src-tauri/Cargo.toml -p exploreasl_gui committed_inheritance_fixture_has_expected_effective_metadata
```

Expect the named test to report `ok`. It checks BIDS version 1.11.2, two
subjects, two imaging sessions (one ExploreASL visit each), no missing JSON
sidecars or ASL context files and no skipped scans. It checks these values
in two separate Siemens acquisition groups with `M0Type: Absent`:

| Acquisition     | PLD (s) | Labeling duration (s) | TE (s) | Selected context            |
| --------------- | ------- | --------------------- | ------ | --------------------------- |
| sub-01 / ses-01 | 2.1     | 1.6                   | 0.012  | label,control,label,control |
| sub-02 / ses-01 | 1.8     | 1.8                   | 0.014  | control,label,control,label |

`sub-02` inherits [asl.json](asl.json) and [aslcontext.tsv](aslcontext.tsv)
from the dataset root. For `sub-01`, the post-labeling delay (PLD) changes
from 1.8 s at the root to 1.9 s at the subject, 2.0 s at the session and
2.1 s beside the image. Labeling duration comes from the subject and echo
time (TE) from the session. The image's context file replaces the entire
root sequence.

Both scans are 3 T, 3D PCASL with two pairs and no background suppression.
Each 384-byte NIfTI-1 file has a 352-byte header/extension area and 32 uint8
samples (2 × 2 × 2 voxels, four volumes, 3 mm isotropic, 4.5 s TR). Headers
specify millimetres, seconds and an identity-oriented spatial transform.

## Check BIDS Review in the development GUI

Use a **fresh, writable copy**. Creating a project writes `project.easl` and
support files. Never select the tracked fixture. From the repository root
in a POSIX shell:

```sh
work=$(mktemp -d) && cp -R test/fixtures/bids-inheritance "$work/bids-inheritance" && echo "$work/bids-inheritance"
```

1. [Start the development app](../../../CONTRIBUTING.md#run-the-desktop-app)
   with `pnpm tauri dev`. A [valid execution profile](../../../docs/setup.md#add-an-execution-profile)
   is required even for review.
2. Under **New project**, open the arrow beside **Choose folder**, select
   **Enter folder path…**, paste the printed path and choose **Use path**.
   Expect **2 participants · 2 imaging sessions**. Choose **Use existing BIDS images**,
   review the planned changes and select **Create project**.
3. In **BIDS Review**, expect **2** subjects, **2** subject/session entries
   and **2** metadata groups. Expand **Subjects (1)** and **Parameters** in
   each group. Match by subject, not group number. Compare `PostLabelingDelay`,
   `LabelingDuration` and `EchoTime` with the table. `ASLContext` summarizes
   the sequence as `label-control pair x2` for `sub-01` and `control-label pair x2`
   for `sub-02`. **Stop here**, before selecting **Confirm and continue**.

The GUI's advisory validator may show warnings. For the separate official
validator check, see [BIDS conformance](../../../tools/bids-conformance/README.md).
These scans are for metadata review only. They cannot establish engine
compatibility or the accuracy of blood flow estimates.
