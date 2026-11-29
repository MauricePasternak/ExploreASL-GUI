# Import original DICOM scans

See how ExploreASL GUI reads a folder of original scanner files and converts them to Brain Imaging Data Structure (BIDS) format. The example files are not provided. You can follow the screenshots without downloading data or running the app. If you try the steps on your own scans, work on a copy of DICOM files you are authorized to use.

The screenshots show a Linux development build. In the public 0.1.2 installer, click **New Project** and choose **Import from DICOM**. In that release, **Completed** does not show a **Committed** count, so check the converted files directly.

## What the original export looks like

In this example, one participant came in for two visits. Each visit has two scan folders: `ASL` for arterial spin labeling and `T1w` for T1-weighted anatomy. The participant and file names below are placeholders. Each scan folder can contain many DICOM files.

```text
sourcedata/
├── participant01_baseline/
│   ├── ASL/
│   │   └── image001.dcm
│   └── T1w/
│       └── image001.dcm
└── participant01_followup1/
    ├── ASL/
    │   └── image001.dcm
    └── T1w/
        └── image001.dcm
```

Your scanner does not have to export folders with these names. The wizard lets you tell the app which parts of your paths identify the participant, visit, and scan type. You do not need to rename the original files to match this example. The screenshots hide participant labels and local paths.

## Create a DICOM project

1. To try this with your own scans, [set up an execution profile](../setup.md). The example uses `MATLAB` with ExploreASL.
2. Create a writable project folder. The example keeps a copy of the DICOM export in a `sourcedata` folder inside the project folder.
3. Under **New project**, click **Choose folder** and select the project folder, one level above `sourcedata`. Select **Import original scanner files (DICOM)** and click **Create project**.
4. On **DICOM Ingestion**, click **Browse** and select `sourcedata`. Leave **Group by subfolder (one folder per scan series)** on for this layout. Click **Scan for DICOMs**.

The app finds four scan folders: one `ASL` and one `T1w` folder per visit. All four follow the same pattern, which the app displays as `<TOKEN>_<TOKEN>/<TOKEN>`. If your files follow more than one pattern, check the sample path for each one.

[![DICOM Ingestion finds four scan folders at depth two, all with the same pattern.](../images/dicom/ingest.png)](../images/dicom/ingest.png)

## Tell the app what each folder name means

Click **Next: Tokenize Paths**. Here, a token is a part of a folder name. In the example, the underscore separates the participant label from the visit. If the app shows the first folder name as one block, click **Split at separators**. Then use the menus under **Sample path**:

| Source value                                   | GUI tag             | ExploreASL term |
| ---------------------------------------------- | ------------------- | --------------- |
| `participant01` before the underscore          | **Subject**         | Subject         |
| `baseline` or `followup1` after the underscore | **Session**         | Visit           |
| No part of the path names a repeat scan        | Leave **Run** unset | Session         |
| `ASL` or `T1w` in the second folder            | **Modality**        | Scan            |

A BIDS session is a visit. A run is a repeat scan within a visit. Tag `followup1` as a **Session**, not a **Run**. When you leave **Run** unset, the preview shows `01` in that part of the path. If your export has an extra folder such as `DICOM` that does not identify a scan or visit, leave its tag on **Ignore**.

[![Path Tokenizer assigns Subject and Session to the split first folder and Modality to the second folder.](../images/dicom/tokenize.png)](../images/dicom/tokenize.png)

## Check the names and scan types

Click **Next: Resolve Aliases** and check the tabs in **Alias Resolution**:

- **Subjects:** Check the names the app will use for participants. Keep a name the app accepts, or choose a different one. No two participants should have the same name in the output.
- **Sessions (visits):** Keep `baseline` at order `1` and `followup1` at order `2`.
- **Runs:** The tab is unavailable because this example does not have repeat scans of the same type within a visit.
- **Modalities:** Map `ASL` to **ASL Acquisition** and `T1w` to **T1-weighted Acquisition**. If your export has a separate M0 calibration scan, identify the correct series before mapping it to **M0 Calibration**. There is no separate M0 scan in this example.

If a folder name could refer to several acquisitions, check the export notes and DICOM series metadata before mapping it. A folder called `ASL` does not tell you the order of control and label volumes or whether the scanner exported a difference image. Leave scans you intend to exclude set to **Ignore**.

[![The Modalities tab maps ASL to ASL Acquisition and T1w to T1-weighted Acquisition.](../images/dicom/modalities.png)](../images/dicom/modalities.png)

## Enter the ASL metadata

Click **Next: Metadata**. If the form does not open, click **Edit Defaults**. Enter the acquisition details from your scan records, such as the labeling method and timing. **ASL Context** identifies each volume in order, for example `control` or `label`. Do not infer the order from a folder name or copy the values shown in the screenshot.

Click **Save Metadata Group** and check the group assigned to each visit. Both visits in the example use **Global Defaults** because they use the same protocol. If some visits used a different protocol, select their rows and use **Apply Override Metadata**.

[![Configure Default BIDS Metadata shows the fields for labeling type, timing, and control and label pair count.](../images/dicom/metadata.png)](../images/dicom/metadata.png)

## Preview and run the import

1. Click **Next: Preview Import**. In **Staging Preview**, check that both visits have an `01/ASL4D` and an `01/T1w` destination and that all four rows use **Global Defaults**.
2. In **ExploreASL Configuration**, expand **sourcestructure.json** to see how the app will temporarily organize the files. Open **studyPar.json** to see which scan settings apply to each visit. Under **Configuration and admission checks**, make sure both files and **Native staging preflight** show `valid`. That last check looks for problems such as missing scans or two folders going to the same place. It does not convert anything.
3. Click **Next: Run Import**. Under **Execution profile**, choose `MATLAB`. Check that the subject is selected, then click **Start Import**. The selection includes both visits.
4. Wait for **COMPLETED**. The example shows `Committed: 1; failed: 0`, meaning the app checked and saved the output for one participant. A completion line in **Import log** does not mean the app has finished checking and moving the files. If the import fails, use **View Errors** before trying again. See the [Import guide](../guide/import.md).

[![Preview Import shows four staging rows and three valid checks.](../images/dicom/preview.png)](../images/dicom/preview.png)

[![Run Import Module reports one committed subject and zero failures, with Next: Parameters enabled.](../images/dicom/completed.png)](../images/dicom/completed.png)

## Check the converted files and open Parameters

Open `rawdata` in the project folder. With the placeholder names above, `sourcedata/participant01_baseline/ASL/` maps to `rawdata/sub-participant01/ses-baseline/perf/`. The T1-weighted files go into `anat/` for the same visit.

Check for `dataset_description.json` in `rawdata/`, a subject folder with `ses-baseline` and `ses-followup1`, and these files inside each visit:

| Folder | Files to check                                       |
| ------ | ---------------------------------------------------- |
| `anat` | `*_T1w.nii.gz` and `*_T1w.json`                      |
| `perf` | `*_asl.nii.gz`, `*_asl.json`, and `*_aslcontext.tsv` |

The `.nii.gz` files contain the converted images. The `.json` files describe the acquisitions, and `*_aslcontext.tsv` lists the volume types. Check that the context table has one row per ASL volume, not counting the header. In the example, each had 80 rows and matched the sequence entered in the wizard. This check does not confirm the scanner's original volume order.

Neither visit had an acquired M0 reference. If your export includes a separate M0 scan, check for `*_m0scan.nii.gz` and its JSON in `perf`. If the reference is a volume within the ASL image, check for `m0scan` at the matching row in `*_aslcontext.tsv`.

Click **Next: Parameters** to open **ExploreASL Processing Parameters**. The example stops after conversion. It does not run Structural, ASL, or Population analysis. Use the [Parameters guide](../guide/parameters.md) to see what to review before processing.

[![ExploreASL Processing Parameters opens after import without running a processing module.](../images/dicom/parameters.png)](../images/dicom/parameters.png)
