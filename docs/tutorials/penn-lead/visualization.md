# Plot the Penn LEAD results

Plot two measurements from [the Penn LEAD processing run](processing.md) and add information from the participant table. The screenshots show 40 visits from 20 participants. The public download does not include that `project.easl` file or the Population results. You can follow the screenshots without the project. If you have a different project that has finished **Population analysis**, use the [visualization guide](../../guide/visualization.md). You do not need to rerun processing.

## Open the project and load a stats file

1. On the home screen, click **Choose project file** under **Open project**. In the public 0.1.2 installer, click **Open Project**. Select `project.easl` in your project folder. If the project is in **Recent projects**, click **Open** on its row instead.
2. Click **Visualization** in the sidebar. If the app opens a later step, click **Back** until you reach **Select Data**.
3. Open **Stats file**. In the development build it appears under **Population statistics**. Choose the **mean · GM · Total** table with both `PV0.5` and `PVC0` in the filename. **GM** means gray matter. The development build shows **40 loaded rows** for this run, one per visit.

If **Visualization** is unavailable, check the **Population analysis** status in **Processing**. If the page opens but lists no statistics, check that you opened the right `project.easl` and that the project still has its tables (`.tsv` files) in `derivatives/ExploreASL/Population/Stats/`. If the app rejects an older project file, open it with the GUI build that created it rather than editing `project.easl`.

## Join the participant table

Skip this optional step if you only want to plot the measurements from ExploreASL. Click **Next** to go to **Column Types**.

1. Under **External Data (optional)**, click **Browse...** and select the `participants.tsv` you copied during import. You can also download it from [Penn LEAD 1.0.5](https://github.com/OpenNeuroDatasets/ds007116/blob/1.0.5/participants.tsv).
2. Under **Join Keys**, click **Add key pair** once. Pick the columns to match across the two tables. Choose `subject` for **qCBF key 1** and `participant_id` for **External key 1**. **qCBF** means quantified CBF. Do not choose `participant_id` on the ExploreASL side. Its values include a visit suffix that the participant table does not have.
3. Leave **Drop join-key columns from external data (recommended)** checked. Scroll down past **Join Preview** and check whether the visits match before you click **Next**. The app opens **Column Types**, where badges marked **External** identify the columns you added.

The app can warn about repeated left keys when a participant has several visits. The Penn LEAD participant table on the right has one row per participant. All 40 visits match and the join adds no rows. If visits do not match, recheck the key choices and the IDs in each table.

[![Select Data shows 40 loaded stats rows and one join key pair, subject on the stats side and participant_id on the external side.](../../images/visualization/join-keys.png)](../../images/visualization/join-keys.png)

Folder paths are hidden in this screenshot.

## Make a scatter plot

1. In **Column Types**, scroll inside the table and confirm that `WM_vol` and `Total_GM_B` are **Continuous**. That means the app treats them as numbers, not categories. Both come from the stats file, so you can make this plot without the participant table.
2. Click **Visualize** if it is shown. If you see **Next** instead, click it to open **Level Ordering**, leave the category order unchanged, and click **Visualize** there.
3. Set **X-axis** to `WM_vol` and **Y-axis (continuous)** to `Total_GM_B`. Leave **Color by** and, if shown, **Connect measurements by** set to **None**. Scroll down to see the scatter plot. In this example the app reports **40 points plotted**.
4. To rename the axes, click **Settings** above the plot and open **Axes**. In the public 0.1.2 installer, scroll to **X-Axis Label & Ticks** and **Y-Axis Label & Ticks** instead. In the two **Axis Label (Legend)** fields, enter `White matter volume (L)` for X and `Mean gray matter CBF (mL/100 g/min)` for Y. Close the settings panel.

[![Scatter plot with 40 points. The X-axis shows white matter volume and the Y-axis shows mean gray matter CBF. Both axis names include units.](../../images/visualization/scatter-plot.png)](../../images/visualization/scatter-plot.png)

The numeric scales are hidden in this screenshot.

If a column is missing from the axis menu, check its type in **Column Types**. If the plot says **No plottable data**, check that both columns have numeric values and clear any limits set in **Axes Range Filters**. When you plot a column from the participant table, unmatched visits do not have a value for that column.

To plot an **External** field, choose one marked **Continuous**. In this example `age_y` comes from `participants.tsv`. The app adds `_y` because the stats file already has a column named `age`. `age_y` records baseline age, not age at each visit.

## Open the blood flow map for a point

Click a point to open its CBF map next to the plot. In builds with **Find a scan**, you can search the plotted scans by subject, session, or run instead. If the scan is missing from the search, check that its measurements appear in the plot. If a point is plotted but its map will not open, check that the processed images are still in the project folder. The statistics table and the image files are separate.

[Back to processing](processing.md) · [Review the Penn LEAD visits next](manifest.md)
