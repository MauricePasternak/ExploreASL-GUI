# Penn LEAD BIDS tutorial

Follow one example with Penn LEAD scans already in Brain Imaging Data Structure (BIDS) format. The app reads the scan settings without converting DICOM files or running ExploreASL.

1. [Import the Penn LEAD scans](#download-and-copy-the-data) and check them on **BIDS Review**. You can do this with the public 0.1.2 installer. You do not need the unreleased ExploreASL build.
2. [Process the scans](processing.md) only if you have a compatible ExploreASL build. Otherwise, stop after import and follow the rest of the example in the screenshots.
3. [Plot the Population results](visualization.md) and open a cerebral blood flow (CBF) map.
4. [Review two visits and preview the manifest](manifest.md) with example ratings.

The public Penn LEAD download does not include the processed project. If you already have a project with completed Population results, use the [visualization](../../guide/visualization.md) and [manifest](../../guide/manifest.md) guides. You do not need to rerun processing.

Before importing, [set up ExploreASL GUI](../../setup.md) and save an execution profile. For other import routes, see the [import guide](../../guide/import.md).

## Download and copy the data

Open [Penn LEAD on OpenNeuro, dataset `ds007116`, version `1.0.5`](https://openneuro.org/datasets/ds007116/versions/1.0.5). You can download the dataset or use the file list to download only what you need. For a first import, pick one `ses-*` folder with all the files below in `perf`:

- `*_asl.nii.gz`, the arterial spin labeling (ASL) image
- `*_asl.json`, the scan settings for that image
- `*_aslcontext.tsv`, the list that tells ExploreASL which volumes are label and control images
- `*_m0scan.nii.gz` and `*_m0scan.json`, the separate M0 scan and its settings. ExploreASL uses this scan to calibrate the blood flow estimates.

Make a folder you can write to, such as `penn-lead-bids`. Copy `dataset_description.json` into it. For each session, copy the files listed above and keep the original folder and file names. Put `sub-*` next to `dataset_description.json`, with `ses-*` inside `sub-*` and `perf` inside `ses-*`. Leave any existing `project.easl` file or `derivatives` folder out of this new copy. Keep the original download unchanged.

If you plan to process the scans later, keep the matching T1-weighted image (`*_T1w.nii.gz`) and its `*_T1w.json` file in the session's `anat` folder. For the optional [participant table example](visualization.md#join-the-participant-table), also copy `participants.tsv` next to `dataset_description.json`. You do not need `participants.json` or other scan types for this import.

## Create the project

> **Public 0.1.2 installer.** Click **New Project** and select `penn-lead-bids`. Choose **Skip Import — review BIDS metadata**, then click **Continue**. The app skips DICOM conversion and opens **BIDS Review**. Go to [Review the scans](#review-the-scans).

The screenshots show a Linux development build that also reports version 0.1.2.

1. On the home screen, click **Choose folder** under **New project**. Select `penn-lead-bids`, the folder with `dataset_description.json`, not an individual participant or session folder.
2. In **Use this existing ASL dataset?**, select **Use existing BIDS images**. Check the participant and imaging session counts. The screenshot shows three participants and six sessions. If you copied one session, expect one participant and one session.
3. Read **What will change?** and expand **Technical details: planned file changes** if you want the file list. Click **Create project**. The app saves project settings and prepares support files without changing your scan files. **BIDS Review** opens and reads the scan settings.

[![ExploreASL GUI home screen with Choose folder under New project.](../../images/bids-import/choose-folder.png)](../../images/bids-import/choose-folder.png)

[![BIDS setup dialog with Use existing BIDS images selected, sample counts, and Create project ready.](../../images/bids-import/create-project.png)](../../images/bids-import/create-project.png)

If the app cannot find usable ASL images, check the folder you selected and look in each session's `perf` folder for the image and matching JSON file. If the app reports missing label and control information, check that you copied the matching `*_aslcontext.tsv` file.

## Review the scans

1. On **BIDS Review**, check the counts in the review panel, not the footer. The public 0.1.2 installer shows the counts inside each group. **Subjects** counts participants. **Subject / session entries** counts visits. Check the **Subjects** list in each group to see which visits it includes.
2. The app groups scans by how they were acquired, not by diagnosis or study arm. Keep the suggested **Group label** or give each group a different name you will recognize. The public 0.1.2 installer labels this field **Group Label**.
3. Check any **Skipped subjects** notice before you confirm. If a visit you expected is missing, check that its files finished downloading and that its image and scan settings are together in `perf`. If **BIDS Review** says **Scan failed** or **No ASL metadata groups detected**, read the message, correct the files or folder access, and click **Retry**.
4. Click **Confirm and continue**, or **Confirm** in the public 0.1.2 installer. The app opens **ExploreASL Processing Parameters**.

[![BIDS Review with one metadata group and the Confirm and continue button. The Subjects list is closed.](../../images/bids-import/bids-review.png)](../../images/bids-import/bids-review.png)

[![ExploreASL Processing Parameters page after confirming BIDS Review.](../../images/bids-import/parameters.png)](../../images/bids-import/parameters.png)

The import is complete. If the sidebar shows only icons, click the chevron at the top to **Expand navigation** and see their labels.

Reaching **Parameters** does not tell you whether ExploreASL can process these scans.

[Check the Penn LEAD processing requirements next](processing.md).
