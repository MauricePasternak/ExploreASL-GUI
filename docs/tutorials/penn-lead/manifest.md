# Review the Penn LEAD visits

Review the quality control (QC) reports for two visits from the [Penn LEAD processing run](processing.md), then preview the manifest. One person used both reviewer tabs on actual reports in a Linux development build. The ratings are examples, not independent reviews or study results.

The public download does not include this processed project. Follow the screenshots here, or use the [manifest guide](../../guide/manifest.md) with a project that has finished **Population analysis**. You do not need to run it again. The screenshots record historical visit ratings. Current builds also require each reviewer to rate every eligible acquired ASL run independently; those run decisions are not supplied by this example. To match the visit-level example counts, use a practice project with exactly two eligible visits. In a larger project, each reviewer must rate the other eligible visits and runs before the app lets you continue.

The app saves reviewer changes to the open project. To practice without changing an existing review, close the project and copy the whole folder. [Open `project.easl`](visualization.md#open-the-project-and-load-a-stats-file) from the copy. If the app asks whether you moved or copied it, choose **Copied**. Click **Manifest** in the sidebar, then open **QC Selection** if it is not already active.

The screenshots hide participant and visit labels, group labels, and individual QC values.

## Review the ASL report before rating

1. In **QC Selection**, click **Add Reviewer** to practice with a second reviewer. The app adds **Reviewer 2** if there is only one reviewer. Current tabs count eligible visit and run decisions, so their totals can exceed the two visits shown here. Anyone with the project open can switch tabs.
2. Select **Reviewer 1**. Find a visit and click **View Report** in the **ASL** column. If there is more than one ASL run, use **Select Run**. The **ASL QC Report** shows fixed axial and coronal slices. Under **ASL-Structural Registration**, the red lines show the white matter outline from the structural image. Use them to check how the blood flow map lines up with the anatomy. Scroll down to **M0-ASL Registration** for the calibration scan alignment and **Quality Control Metrics** for the measurements the app found.
3. Close the report and choose a verdict on that row. **Complete** means processing finished, not that the visit passed QC. Use your study's review criteria. In this practice example, **Reviewer 1** chose **Pass**.
4. Select **Reviewer 2** and open the report for the same visit and run. To try the controls, close the report and choose **Fail**. Select **Other** under **Fail reason**, called **Reason** in the public 0.1.2 installer. A Fail needs a reason before it counts as a completed review. Type `Uneven signal across several slices.` in **Notes (optional)** and click outside the field.

[![ASL QC Report shows axial and coronal registration mosaics for the visit reviewed by both practice reviewers.](../../images/manifest/asl-qc-report.png)](../../images/manifest/asl-qc-report.png)

If a row shows **No Report**, check the module status and its **View Logs** or **View Errors** link, if present. A missing report does not tell you whether a scan passed. You can also [open the same visit and run in Visualization](visualization.md#open-the-blood-flow-map-for-a-point) to inspect individual slices. That view does not show the report's red registration outlines.

Both practice reviewers opened the report for the other visit and marked it **Pass**. Reviewer 1 noted that the perfusion signal appeared high in left frontal white matter. Use **Notes (optional)** to record what you see, not a diagnosis. After editing a note on an existing verdict, click outside the field.

[![QC Selection shows two reviewer tabs. Reviewer 2 has one Pass and one Fail with the reason Other and a note.](../../images/manifest/qc-selection.png)](../../images/manifest/qc-selection.png)

In a current build, inspect and rate each labeled ASL-run row separately for every reviewer; do not copy the historical visit decisions onto runs. Click **Next** when every reviewer has rated every eligible visit and run. If it is unavailable, check each reviewer tab for **Neutral** rows, a **Fail** with no reason, or unfinished notes. Clear any filters so you can see all units. **No Info** means the app loaded QC data but found no entry for that visit; its visit and runs do not require ratings. If all reviewers agree, the app skips **Verdict Resolution**.

## Resolve the disagreement

1. In **Verdict Resolution**, compare the original ratings. Click **View Images/Reports** to reopen the ASL report for the visit. You can also use **QC Metrics** and **View Logs** on that row. If you need to check another run from the same visit, go back to **QC Selection**, open **View Report**, and use **Select Run**.
2. Close the report. Under **Final Verdict**, choose **Fail** and select **Other** in **Reason required**. Type `Uneven perfusion signal across multiple slices.` in **Notes (optional)** and click outside the field.
3. Check for **All disagreements resolved**, then click **Next**. Any independently recorded run conflicts also need their own resolution; the historical visit resolution shown here does not resolve them. Run conflict reports open that run; metrics and logs remain visit evidence.

[![Verdict Resolution keeps Reviewer 1's Pass and Reviewer 2's Fail visible beside the resolved final Fail.](../../images/manifest/verdict-resolution.png)](../../images/manifest/verdict-resolution.png)

## Check the final verdict in the preview

In **Preview & Export**, find **QC Summary**. This practice review shows **Pass / Total (subject-sessions)** as `1 / 2` and **Fail Reasons** as `other: 1`. The total counts reviewed visits, not unique participants. The summary uses the final Fail. **Inter-Rater Agreement** still compares the original ratings, which matched for one of the two visits.

[![Preview & Export shows the export buttons and QC Summary with one Pass out of two visits and one failure recorded as Other.](../../images/manifest/preview-export.png)](../../images/manifest/preview-export.png)

Review **Study Parameters** and **Software Manifest**. Check the **Methods** draft under **Pipeline Summary** against the processing you ran before using it in a publication. If ratings are marked **Stale** after a rerun, review the new results before exporting.

Previewing does not save a file. Use **Export Markdown** or **Export HTML** to save the manifest. In current builds, **Export ratings…** opens the save dialog directly with `manifest_export.csv`; use a `.tsv` extension for the same table with tabs. **Enter path…** offers the same export by absolute path. Each visit and each actual ASL run has its own row, with source filenames, side-by-side reviewer originals, initial agreement, final verdict and explicit resolution reason/comments. This replaces the older visit-only CSV and its statistics footer. See [Read the ratings table](../../guide/manifest.md#read-the-ratings-table). Run rows describe your separately recorded ratings, not the historical visit ratings shown above. Check any export for participant identifiers, filenames and sensitive comments before sharing it.

[Back to visualization](visualization.md) · [Back to the tutorial itinerary](index.md)
