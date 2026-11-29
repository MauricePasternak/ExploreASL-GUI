# Process the Penn LEAD scans

Start with a few visits in your [Penn LEAD project](index.md). **Structural** processes the T1-weighted anatomy. **ASL** produces cerebral blood flow (CBF) maps. Run **Population analysis** separately to get tables of measurements such as mean CBF in brain regions.

> **Before processing Penn LEAD.** You need a confirmed import, a valid execution profile, and an ExploreASL build that can link the separate M0 calibration images and recognize the Siemens 3D spiral readout. This example used an [unreleased ExploreASL build](#what-this-penn-lead-run-verified). The public GUI installer does not include it. If you do not have a build that supports both, stop after import and follow this page in the screenshots.

The GUI calls a BIDS imaging session a **Session**. ExploreASL calls it a **Visit**. A **Run** is an acquisition within that visit. ExploreASL calls an ASL run a **Session** in its output. For other datasets, see the [parameters](../../guide/parameters.md) and [processing](../../guide/processing.md) guides.

## Start with a small run

1. Open **Parameters**. Under **General Settings**, set **Processing quality** to **Normal processing**. Under **M0 Configuration**, set **M0 source** to **Separate M0 scan**. Use these settings for this example.
2. Open **Processing**. Use **Deselect all** if needed, then check the rows for the visits you want to process. Make sure each has its T1-weighted and ASL images and the files needed to calibrate CBF. Under **Execution profile**, choose the profile you saved in [Settings](../../setup.md#add-an-execution-profile).
3. Under **What to process**, select **Structural** and **ASL**. Set **Parallel workers** to `1` for a first test. The run in the screenshots used eight workers.
4. Click **Start**. In the development build, **Run settings** shows the modules and worker count, and the progress list shows which visits are running or waiting.

> **Public 0.1.2 installer.** Look for **Modules** and **Workers** instead of **What to process** and **Parallel workers**. In the **Population Analysis** card, the count says **subjects eligible** but counts visits.

[![Processing dashboard shows eight workers, with some Structural visits running and others pending.](../../images/processing/structural-running.png)](../../images/processing/structural-running.png)

The processing screenshots hide participant IDs and individual visit labels.

If **Start** is unavailable, read the message beside the run controls. Check your visit selection and execution profile. If the app asks you to confirm missing switch choices, go back to **Parameters**, review the proposed On/Off settings, and click **Confirm missing switch choices**.

## Check what finished

When the run ends, check the **Structural** and **ASL** columns for each visit. **Complete** means that module finished, not that the images passed quality control. If a visit did not finish, open **View Errors** or **View Logs** for that visit and module, if available. Check the reported error before retrying. Review the selection before starting a new run so you do not overwrite completed results by mistake.

[![Processing shows 40 of 40 visits complete for Structural and ASL.](../../images/processing/structural-and-asl-complete.png)](../../images/processing/structural-and-asl-complete.png)

## Run Population separately

1. Check the **Population analysis** card. It shows how many visits have results that can be used for this study-level run. The screenshot shows **40 of 40 sessions ready**. If fewer visits are ready than you expected, check the **Structural** and **ASL** statuses and logs before continuing.
2. Clear the **Structural** and **ASL** checkboxes, then select **Enable population analysis**. The option is unavailable while either module is selected or no visit is ready. Check that **Parallel workers** is `1`, then click **Start**.
3. After the run, look for a check mark by the Population status. If it does not complete, look for **View Errors** or **View Logs** in the **Population analysis** card.

[![Population shows one completed run. All 40 visits are still complete for Structural and ASL.](../../images/processing/population-complete.png)](../../images/processing/population-complete.png)

## What this Penn LEAD run verified

We used a fresh BIDS copy of 40 complete visits from 20 participants in [Penn LEAD 1.0.5](https://openneuro.org/datasets/ds007116/versions/1.0.5). Two other downloaded visits lacked both ASL and M0 images, and one lacked a T1-weighted image. No acquisition images or sidecars changed. We left the atlas settings unset, so ExploreASL used its default Population brain region definitions.

We used a Linux development build of ExploreASL GUI that reported version 0.1.2 and MATLAB R2022b Update 10. We ran an unreleased ExploreASL `2.0.0_BETA` snapshot from `a084b161d96e999adb174deb1939c31bd1cfe375` with extra spiral fixes. The snapshot retained the [separate M0 parsing fix](https://github.com/ExploreASL/ExploreASL/pull/2182). It linked each M0 and detected the Siemens 3D spiral readout described in the [dataset notes](https://github.com/OpenNeuroDatasets/ds007116/blob/1.0.5/README#perfusion-mri), even though the sidecars omit `PulseSequenceType`. The SHA-256 of the snapshot's file manifest was `61c5d6f3e8774c1ba6ef770bb8cbeb14c5ce6c00dee181210c68a4a0215960ef`. This result does not establish support in released builds.

Structural and ASL took about 78 minutes. Population took about 18 minutes. MATLAB read all 80 CBF maps, one in the participant's own image space and one in standard space per visit. Each contained finite, nonzero voxel values. We also checked the fresh Population mean image and statistics. These checks confirm that the run completed and produced readable results. They do not establish scientific accuracy or replace study-specific quality control.

[Back to import](index.md) · [Plot the Penn LEAD results next](visualization.md)
