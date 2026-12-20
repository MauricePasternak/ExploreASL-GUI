# Plot results and inspect images

Open **Visualization** after [Population analysis](processing.md#run-population-analysis) has completed. The page plots measurements from ExploreASL and can open the processed blood flow map for a plotted scan. If the page is unavailable, check **Processing** for active work or an incomplete Population run.

## Select Data

Under **Population statistics**, choose a **Stats file**. These tab-separated tables live in `derivatives/ExploreASL/Population/Stats/`. A filename can identify the statistic, tissue, and atlas. Check these before choosing a table. For example, mean and median summarize values in a region, but a coefficient of variation (CoV) describes variation relative to the mean, not the amount of blood flow. **qCBF** means quantified cerebral blood flow. The GUI uses **qCBF** to refer to the ExploreASL side of the setup even when you select a different statistic.

Check the number of loaded rows. Rows describe measurements, so one participant can account for several rows across visits or runs. If you see **No statistics files found in Population/Stats**, check that you opened the correct `project.easl` and that the Population run produced tables in that project. Changing the **Stats file** resets the setup that depends on it.

### External Data (optional)

Skip this section and click **Next** if you only need the Population table. To add columns from another table, use **Browse...** for a CSV, TSV, or XLSX file. For XLSX, the app reads the first sheet. Use a table approved for this project, without direct identifiers such as names or medical record numbers.

1. Under **Join Keys**, click **Add key pair**. A key is a column whose values identify matching rows. Choose a **qCBF key** and an **External key** for each pair. The app compares values, not column names. It ignores letter case, surrounding spaces, and a leading `sub-`, but does not remove visit suffixes or leading zeros. Use the keys that match what each external row describes: a participant, a visit, or an individual run. With several pairs, all of them must match.
2. Under **Options**, check which character separates the CSV columns if they look wrong. Use **NA tokens** to tell the app which entries mean a value is missing. Leave **Drop join-key columns from external data (recommended)** checked unless you need both copies of the keys.
3. Check **Join Preview** and the matching counts before clicking **Next**. A join keeps the original stats rows. Unmatched rows have missing values in the added columns. A participant repeated on the stats side can match one participant row on the external side without increasing the row count. Multiple matching rows on the external side duplicate the stats row. If that is not intended, correct the table or add keys for visit or run. An empty or incomplete key list does not apply a join, even if the app lets you click **Next**.

The join does not edit either source file. If a saved external file is missing, unreadable, or changed, use **Relink** or remove it to continue without it. Confirming a replacement with different contents resets the dependent join and chart settings.

## Column Types

Check the inferred type before using a column. A number can represent an identifier or a category, not just a measurement. The types determine which menus list the column:

| Type           | Use it for                                       |
| -------------- | ------------------------------------------------ |
| **Continuous** | Numerical measurements. Required for the Y-axis. |
| **Ordinal**    | Categories with an intended order.               |
| **Nominal**    | Categories with no inherent order.               |
| **Excluded**   | Columns you do not want to use in the chart.     |

The app marks identifiers with **ID** and labels the columns from the external table. When two columns share a name and are not used as keys, the app adds `_x` to the stats column and `_y` to the external column. The `subject`, `session`, and `run` columns stay as categories. Some ExploreASL measurements are always **Continuous**. After checking the types, click **Next** if the app shows it, or **Visualize** to open the chart.

## Level Ordering

This step appears only if there are categorical columns. Choose a column and use the arrow buttons to order its levels, such as the labels for a series of visits. The chart uses that order for the axis or color groups that use this column. Ordering does not change the values or turn nominal categories into ordinal ones. Click **Visualize** when ready.

## Visualize

### Make a chart

- Choose **X-axis** and **Y-axis (continuous)**. With connections off, two continuous axes give a scatter plot. A categorical X-axis gives a swarm plot, which shows individual measurements within each category. Use **Color by** to color points by a categorical column.
- Use **Connect measurements by** only when you want to follow repeated measurements for a group, such as a subject. This choice is independent of **Color by**. Connections need an ordinal or continuous X-axis. They connect visible measurements in X order and do not estimate missing values. If a group has several measurements at the same X value, its points remain visible without a line.
- Open **Settings** for chart appearance, axis labels, range filters, and image display. Range filters change which points and scans are visible. Clear them if a point is missing. **Show right Y-axis** repeats the Y scale; it does not plot a second measure.

If a column is missing from an axis menu, check **Column Types**. If **No plottable data** appears, check both axes for missing or nonnumeric values where numbers are needed, and clear any range filters. A row with a missing axis value cannot be plotted.

### Open a map and compare scans

Click a point or use **Find a scan** to search the plotted scans by subject, session, or run. If points overlap, **Choose a point** lets you select the intended scan. The selected map opens beside the chart. Check the subject, visit, run, and the source table and units in the measurement panel before comparing values. Click or scroll through slices. Hover over a CBF slice to read a voxel value and its location without moving the crosshair. Use **Settings** > **Images** to change the layout and display options.

In the development build, **Companion** controls the second image pane:

- **Off** hides the second pane. **Structural** shows the selected visit's processed anatomy, if available.
- **Pin current** keeps the current CBF scan as one reference and opens **Pinned** mode. Select another plotted scan to compare it with the reference. Switch to **Structural** and back to **Pinned** to return to the same reference. **Unpin** clears it. The reference is temporary and does not stay pinned after you leave **Visualize**.
- **Link navigation** moves the crosshair and shares two-dimensional pan and zoom between loaded panes in image coordinates measured in millimeters. This does not register the images or prove alignment. In **Pinned** mode, **Share CBF window** gives two loaded CBF maps the same display limits without changing the image values. Each pane shows its own CBF value at the crosshair. A structural image keeps its own grayscale display limits.

An image can be missing even when its point plots. Check that the processed images for that visit and run are still in the project. If the viewer reports that graphics support is unavailable, the chart can still work. For fixed registration images and a place to record review decisions, use [Manifest](manifest.md#qc-selection).

For example table and column choices, see [Plot Penn LEAD Population results](../tutorials/penn-lead/visualization.md).
