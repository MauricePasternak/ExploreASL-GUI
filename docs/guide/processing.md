# Run and check processing

Open **Processing** after [import](import.md) and [reviewing Parameters](parameters.md). Use **Structural** and **ASL** for individual visits. Run **Population analysis** separately to summarize the study. A session in the GUI is an imaging visit. A run is a repeat acquisition within a visit. See [the terminology table](import.md#subject-session-and-run) when reading ExploreASL logs.

## Check the inputs

- **Structural** processes a T1-weighted anatomical image. It produces results such as tissue maps and alignment information. The GUI's initial file check recognizes other anatomical scan types, but that does not mean a visit has the T1-weighted image ExploreASL needs. Keep any additional inputs required by your structural settings.
- **ASL** processes the perfusion images and produces cerebral blood flow (CBF) maps. Check for the ASL image and acquisition metadata and, where applicable, the calibration scan. M0 is the reference signal used to calibrate the flow estimate. The way ExploreASL finds and uses it depends on the acquisition and the installed ExploreASL version.
- **Population analysis** uses processed Structural and ASL results. It can produce study summary images and tables of measurements for brain regions. Choose which regions and existing image types to summarize in [Atlases](parameters.md#atlases).

Keep your source and project folders readable and allow enough writable space for derivatives. Use an ExploreASL build that supports your acquisition. A valid execution profile and a successful import do not check the MATLAB license, image contents, or protocol compatibility.

## Choose work for the next run

1. Under **Subject / session selection**, check the visits you want to process. For a new dataset or setup, start with a small set whose inputs you have checked. Check the selection count before starting, even if the table is filtered.
2. Under **Execution settings**, choose the **Execution profile**. Under **What to process**, choose **Structural**, **ASL**, or both. If you choose ASL and a selected visit has no ASL image, the app blocks the run. Remove that visit from the ASL selection or fix its source before retrying.
3. Set **Parallel workers**. Workers can process different visits at the same time. The maximum shown depends on the computer, and there cannot be more active workers than selected visits.
4. Click **Start**. If **Resolve before starting** appears, read the message for the missing selection, invalid profile, or other check. If it asks about missing switch choices, go to **Parameters** and click **Confirm missing switch choices** after reviewing them. If the visit list cannot be verified, check that you opened the right project and its files are accessible, then click **Retry**.

> In the public 0.1.2 installer, look for **Modules** and **Workers**.

Use **Source file changes** > **Rebuild converted data from source files** for a Structural or ASL run if the source files changed after setup and the converted inputs need rebuilding. It does not update the acquisition groups in **Import**. If the GUI reports **BIDS setup needs repair**, open **Review repair** and check the listed changes and conflicts. Confirm a suitable repair before trying the run again.

## Follow the run and check results

During a run, **Run settings** shows which modules and worker count it is using. The progress list shows work that is pending, running, or done. Expand a visit with multiple ASL runs to see progress for each run. Parameter edits apply to the next run. To end active work, click **Stop processing** and confirm. Wait while the app finalizes results or cleanup. If the app stopped unexpectedly and asks you to confirm, check in your operating system that the MATLAB or Apptainer workers for this run have stopped before confirming.

After the run, check the **Structural** and **ASL** columns for each visit. **Complete** means the module finished, not that the scan passed quality control. **No data** means the app did not find the scans the module needs. **Incomplete** means the app did not record completion. **Outdated** means a step this result depends on ran again more recently. If a result is missing or incomplete, use **View Errors** or **View Logs**, where available. **View Report** opens the saved quality control images and measurements the app can show. ASL logs and reports can have a run selector.

Correct the reported problem before retrying. If **Run completed subjects again?** appears, review the listed visits and modules. **Run again** can overwrite their existing results.

## Run Population analysis

1. Check **Population analysis** for the number of sessions ready. The app counts eligible visits across the whole project, not just the visits you selected. A visit counts if Structural is **Complete** and at least one ASL run is **Complete** or **Outdated**. Check outdated or incomplete runs before using their results.
2. Clear **Structural** and **ASL**. Select **Enable population analysis**, which needs at least one ready visit. Population is a study-level run; the visit checkboxes do not limit it. It must run with one worker. Check **Parallel workers** before clicking **Start**.
3. Check **Status** in the **Population analysis** card when the run ends. If incomplete, open **View Errors** or **View Logs** in that card if available. Files are under `derivatives/ExploreASL/Population/`; the regional statistics tables are in `Stats/` inside that folder.

Population completion opens [Visualization](visualization.md) and [Manifest](manifest.md). Check which visits and runs contributed before using the summary. See [the Penn LEAD processing tutorial](../tutorials/penn-lead/processing.md) for an example run and its version constraints.
