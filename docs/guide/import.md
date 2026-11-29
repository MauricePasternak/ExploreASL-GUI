# Import scans

Start here if you have original MRI scanner files in DICOM format or images already organized in Brain Imaging Data Structure (BIDS) format. Arterial spin labeling (ASL) is an MRI technique that uses labeled blood as a tracer to measure blood flow. BIDS specifies where the images and their acquisition information go. Use **BIDS Review** for existing BIDS ASL images and the DICOM wizard to convert original scanner files.

## Create a project

1. [Set up an execution profile](../setup.md#add-an-execution-profile). The GUI requires one even for BIDS Review, which does not run MATLAB or convert scans.
2. On the home screen, choose **New project** and click **Choose folder**. For BIDS, select a writable working copy of the dataset root, where the `sub-*` folders sit. For DICOM, choose a writable project folder for the converted images and results. You pick the original DICOM folder later. Use **Open project** if the folder already contains `project.easl`.
3. Select **Use existing BIDS images** or **Import original scanner files (DICOM)**. This choice cannot be changed after project creation. Check **What will change?** and, when shown, **Technical details: planned file changes**. **Create project** writes `project.easl` and any listed support files. BIDS setup can prepare `rawdata/` for compatibility and update `.bidsignore`. It does not convert or move your existing BIDS scans. If setup is blocked, read the conflict or choose another writable folder. Do not remove existing files to clear a conflict without first checking what they contain.

> In the public 0.1.2 installer, click **New Project** and choose **Skip Import — review BIDS metadata**, then **Continue** to use existing BIDS images.

### Subject, session, and run

| In the GUI and BIDS | Meaning                                              | In ExploreASL |
| ------------------- | ---------------------------------------------------- | ------------- |
| Subject             | A participant                                        | Subject       |
| Session             | An imaging visit for that participant                | Visit         |
| Run                 | A repeat acquisition within a visit                  | Session       |
| Modality            | The type of scan, such as ASL or T1-weighted anatomy | Scan          |

A participant can have several visits. A visit can contain several ASL runs. A subject/session count is a count of visits, not of participants or runs.

## Use existing BIDS images

Before creating the project, check for ASL NIfTI images (`*_asl.nii` or `*_asl.nii.gz`) in `perf/`, with applicable acquisition metadata in `*_asl.json` and volume labels in `*_aslcontext.tsv`. The context file identifies the volume types, such as label and control. Keep the BIDS names and folder structure, including any metadata shared at a higher folder level. If you plan to process the data, keep the T1-weighted images and any calibration or other scans required by the acquisition. See [Processing inputs](processing.md#check-the-inputs).

1. In **Use this existing ASL dataset?**, check the initial participant and imaging session counts. Detection checks file presence, not whether ExploreASL can process the scans. If **No usable BIDS ASL images found** appears, check the selected folder, the ASL images and their JSON files. Missing context files can allow detection but exclude affected visits from BIDS Review. If **Dataset information needs attention** appears, you can review the scans, but the GUI does not repair `dataset_description.json`.
2. In **BIDS Review**, check **Subjects**, **Subject / session entries**, and **Metadata groups**. Groups describe how scans were acquired, not diagnoses or study arms. Open each group's **Parameters** and **Subjects** to see the recorded settings and which visits belong to the group. You can edit **Group label**. Give each group a different name. This page does not change scan settings or let you move individual runs between groups.
3. Read **Skipped subjects** before confirming. For **Scan failed** or **No ASL metadata groups detected**, check folder access and the applicable JSON and context files, then click **Retry**. **Conflicting acquisition groups** means one visit's runs fall into different groups. The GUI accepts only one acquisition group per visit. Check the source metadata and scan again; renaming groups cannot resolve a real acquisition difference.
4. Click **Confirm and continue** to save the group assignments and open [Parameters](parameters.md). The public 0.1.2 installer labels this button **Confirm**. When you return to **Import**, the confirmed summary is read-only. Use **Re-scan BIDS** after correcting or adding files, then confirm again to replace the saved assignments. A failed re-scan leaves the last confirmed review intact.

If the root has `participants.tsv`, it stays unchanged. During processing, ExploreASL uses a separate working `participants.tsv` under `derivatives/ExploreASL/` for derived participant information.

For a worked example, see [Import Penn LEAD BIDS data](../tutorials/penn-lead/index.md).

### BIDS validation

**BIDS validation** checks the whole dataset locally, automatically alongside the initial BIDS metadata scan and after a settled DICOM import commits output. For DICOM projects it checks `rawdata/`, not the original scanner files or staging. The panel remains available if BIDS metadata scanning fails or finds no groups, and when you revisit Import.

Use **Run validation**, or **Run validation again** after correcting files externally, without re-scanning metadata or converting scans again. Active import or processing work, or required confirmation that external work has stopped, disables this action with an explanation. Reports are session-only and reflect that check, not subsequent file changes.

Review the error/warning counts and paginated findings. Locations are dataset-relative, even when they begin with `/`. **Validation could not complete** means the check itself failed; read its guidance and retry. **No issues reported** is not certification: the Rust validator is beta with incomplete official-validator parity. Findings are advisory and do not change confirmation, import outcomes, or ExploreASL processing eligibility.

## Import original scanner files

The wizard uses folder and file names to match participants, visits, runs, and scan types. Check the assignments against the scan protocol and the original export. Use data approved for your workspace. Changing subject aliases changes names in the output; it does not de-identify the original files, exported images, or logs.

### Ingest DICOMs

Click **Browse** and choose the source folder that contains the scanner files for the study. The app searches inside that folder for files ending in `.dcm`. Leave **Group by subfolder (one folder per scan series)** on if each scan series has its own folder. Turn it off for files stored together without per-series folders. Click **Scan for DICOMs** and review the detected path patterns before clicking **Next: Tokenize Paths**. If the scan fails, check the source folder and read access. If a saved source is unavailable, use **Relink**. If the new folder has a different structure, check what will change before accepting it.

### Tokenize Paths

For each pattern, use its **Sample path** to tag the folder names, filename parts, or split tokens that identify the **Subject**, **Session**, **Run**, and **Modality**. Use **Settings** > **Import** > **Tokenizer Delimiters** if names need to split at a different character. Check the live preview for every pattern. The wizard needs a subject and modality; it uses `01` when you do not capture a session or run. This step does not rename anything on disk.

### Resolve Aliases

- **Subjects** lets you map captured names to output subject identifiers. Check for invalid names and duplicates.
- **Sessions (visits)** and **Runs** let you name and order the captured visits and runs. The order is shared across subjects. A tab is unavailable if you did not capture that part of the path.
- **Modalities** maps captured scan names to the scan types ExploreASL expects. Choose **ASL Acquisition**, **T1-weighted Acquisition**, or another matching type, such as **M0 Calibration** for a separate M0 scan. Use **Ignore** for unwanted series. You must map at least one modality to ASL or T1-weighted anatomy to continue. That check alone does not mean the project has all the data needed for processing.

### Metadata

Open **Edit Defaults** to record the acquisition settings that most visits share. For visits acquired differently, select those rows under **Discovered combinations** and click **Apply Override Metadata**. Check the selected count: it includes rows on other pages and hidden by filters.

- Use **Group Label** to name the acquisition group, not a clinical group.
- Use **ASL / M0 Context** to describe the order and types of volumes and where the M0 signal comes from. M0 is the reference signal used to calibrate the ASL blood flow estimate.
- Use **Vendor & Sequence Related** and **Core ASL Parameters** for scanner, sequence, and timing details. Enter values from the acquisition protocol or confirmed scan records in the units shown.

Click **Save Metadata Group** to apply the form. These groups become entries in `studyPar.json` for the import.

### Preview Import

Check the proposed `Subject/Session/Run/Modality` paths, which show how the app will organize the scans. It uses temporary links and leaves the original folders unchanged. **Configuration and admission checks** tells you whether the settings files and paths are ready. If **Next: Run Import** is unavailable, look for missing files, two scan folders mapped to the same place, or incomplete scan settings. Check that the app can read the source folder and that you have a valid execution profile.

### Run Import Module

Choose an **Execution profile**, select the subjects to import, and click **Start Import**. A selection includes **every visit** of each selected subject. The **Import log** shows conversion progress. Wait until the app finishes verifying and moving the output before closing the project. Converted BIDS subject folders go under `rawdata/`. The **Committed** and **failed** counts show which subject outputs were accepted. If some subjects fail, inspect the log and retry just the subjects that need it. An interrupted run can require confirmation that MATLAB or Apptainer has stopped before you try again.

If **Replace existing imported data?** appears, review its file list before clicking **Replace and import**. Each verified replacement replaces the whole selected subject's imported output, including any older visits absent from the new output. Existing processing results are not refreshed by import. When all required cleanup succeeds, the app removes temporary staging unless **Preserve staging directory** is on in **Settings** > **Import**.

After verifying the imported subjects, use **Next: Parameters** to review the processing settings. For a worked example, see [Import original DICOM scans](../tutorials/dicom.md).
