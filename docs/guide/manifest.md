# Review quality control and export a manifest

Open **Manifest** after [Population analysis](processing.md#run-population-analysis). If the sidebar entry is unavailable, check the Population status and wait for any active processing to finish. The manifest records study settings and review decisions. It does not replace your study's quality control (QC) criteria or tell you how to interpret clinical images.

The GUI saves reviewer changes in the project. To practice without changing an existing review, close the project, copy the whole project folder, then [open the copy](../setup.md#use-app-settings-and-open-projects).

## QC Selection

### Set up reviewers and inspect a visit

The project starts with one reviewer. Use **Add Reviewer** if more people will review the scans. The app supports up to five reviewers. Each tab shows only that reviewer's decisions and completion count. The tabs are not user accounts, and anyone with the project open can switch between them. Removing a reviewer deletes that person's recorded verdicts.

Each row in **QC Selection** identifies either a participant visit or one of its acquired ASL runs. Find it by subject, group, or **Visit (GUI Session)**. The GUI/BIDS Session is an ExploreASL Visit; an ASL run is an ExploreASL Session. For both Structural and ASL, open **View Report** to inspect available images, or use **View Logs** or **View Errors** to check processing evidence. A run's ASL report opens that run; metrics and logs are visit-level context.

- **Structural QC Report** shows fixed axial and coronal slices of T1-weighted anatomy in standard space, with the white matter segmentation overlaid in red.
- **ASL QC Report** shows fixed slices for the selected ASL run. If the visit has several runs, use **Select Run** to review them. **ASL-Structural Registration** shows the blood flow map with a red white matter outline from the structural image. **M0-ASL Registration** shows how the M0 calibration image aligns with ASL when that report is available. **Quality Control Metrics** lists the measurements the app found.

**Complete** means the module finished. It does not mean the visit passed QC. **No Report** means that report is unavailable, not that the scan passed or failed. Check the logs and results. Use [Visualization](visualization.md#open-a-map-and-compare-scans) to inspect individual CBF slices; the report shows separate, fixed QC images.

### Record decisions and finish the review

1. For each eligible visit and each of its ASL runs, choose **Pass** or **Fail** using your study's review rules. A Fail needs a **Fail reason** before it counts. Use **Notes (optional)** for observations and click outside the field to commit an edited note. For example, you can pass the visit and run 1 while failing run 2 for motion. These are three independent decisions; none fills another row.
2. Use the filters to find **Neutral**, **Fail**, or **Stale** rows. **Neutral** means no finished decision. **No Info** means the app loaded QC metrics but found no entry for that visit. These rows do not need a verdict. **Stale** warns that processing evidence changed after a rating. Recheck the evidence and update the decision before export.
3. Check the completion counts for **every reviewer** before clicking **Next**. Search, filters, and pagination only change the display. If the button is unavailable, look for unrated eligible visits or runs, Fail decisions without reasons, or unfinished notes across the reviewer tabs. Reopening an older review preserves visit ratings but leaves acquired runs unrated. No Info visits and their runs do not count toward completion.

**Mark complete visits→Pass** records Pass for the active reviewer on visits with both modules complete and QC information. It does not rate ASL runs. It can overwrite earlier visit decisions and is not a QC test. Use it only if those visits have already been reviewed and all qualify as Pass under your study's rules.

**QC evidence unavailable** is different from **No Info**. It means the app could not load the metrics. If that message or **Subject roster unavailable** appears, check that the correct project and its Population outputs are present and readable. Existing decisions remain stored.

## Verdict Resolution

This step appears only when reviewers split **Pass** and **Fail** on the same eligible visit or ASL run. Different reasons for the same decision do not count as a disagreement. If there is one reviewer or all reviewers agree, the app goes straight to **Preview & Export**.

Compare the original ratings and use **View Images/Reports**, **QC Metrics**, or **View Logs** to revisit the evidence. Run conflicts open the selected run's report; metrics and logs remain visit evidence. Set **Final Verdict** to **Pass** or **Fail** for each disagreement. A Fail requires a reason. Click outside any edited notes field to commit the note. The final decision does not overwrite the individual ratings or resolve a sibling unit.

**Resolve all as** followed by a reviewer name applies that reviewer's decisions to unresolved visit/run conflicts, skipping existing resolutions and pending edits. Use it only if that is the agreed resolution. **Next** becomes available once all disagreements and pending edits are resolved. If original ratings change, check whether the affected unit needs resolution again.

## Preview & Export

Check the sections before saving a file:

- **Study Parameters** lists acquisition settings by group. Check the counts for participants, visits, and ASL runs separately.
- **Software Manifest** lists software versions and available processing settings. Check which versions the app recorded during processing and which come from a current profile or are unknown.
- **QC Summary** shows final Pass and Fail counts, failure reasons, and metrics by group. **Pass / Total (subject-sessions)** counts reviewed visits and excludes **No Info**. Each metric uses visits with a final Pass and an available value for that metric. **Mean Motion** uses the maximum RMS motion across ASL runs for each visit. The `n` beside each mean counts contributing visits. The sample standard deviation (SD) is **N/A** when fewer than two visits contribute.
- **Inter-Rater Agreement** compares original visit ratings overall and by group when there are multiple reviewers.
- **Pipeline Summary** can include a **Methods** draft and **References**. Check the draft against the inputs, software, and processing you used before including it in a report or publication.

Previewing does not save a file. Use **Export Markdown** for editable text or **Export HTML** for a standalone page. **Export ratings…** opens the save dialog directly, defaulting to `manifest_export.csv`; choose a `.csv` or `.tsv` filename for the same table with commas or tabs. The existing **Enter path…** alternative accepts an absolute path with either extension, case-insensitively. Cancelling writes nothing. Choose an approved save location.

Wait for the **saved** notification before sharing the file. If the save dialog fails, use **Enter path…**. If the file cannot be written, check the destination folder and try again.

### Interpret inter-rater agreement

Preview, Markdown and HTML count only current visits for which every registered reviewer recorded **Pass** or **Fail** before resolution. **No Info** visits are excluded. Run ratings and subsequent resolutions do not affect agreement. Each eligible visit counts once in `n`, even if the participant returned for several visits.

- **Initial Agreement Rate** is the percentage of these visits with a unanimous decision.
- **Cohen’s kappa** (two reviewers) adjusts that agreement for chance using each reviewer’s own Pass and Fail proportions.
- **Fleiss’ kappa** (three or more reviewers) uses the average agreement between reviewer pairs within visits. It estimates chance agreement from Pass and Fail proportions pooled across all reviewers. For example, a Pass/Pass/Fail split counts as one agreeing pair out of three, but the visit is not unanimous.

Kappa (κ) is 0 for agreement at the level expected by chance, negative below it and 1 for perfect agreement. It is **N/A** with fewer than two eligible visits or when all ratings fall in one category.

Visits from the same participant can be correlated. To estimate an approximate **95% confidence interval (CI)**, the GUI uses a participant-level percentile bootstrap, separately for the overall result and each group:

1. Draw as many participants as contributed eligible visits to that analysis, sampling with replacement. Each draw includes all of that participant’s eligible visits in the analysis with their original reviewer ratings. Drawing a participant twice includes their visits twice.
2. Recalculate agreement, Pass and Fail proportions and κ for each of 2,000 samples. A fixed seed makes the results reproducible.
3. Exclude samples with undefined κ, such as samples with only Pass ratings. The brackets show the linearly interpolated 2.5th and 97.5th percentiles of the remaining estimates.

**95% CI unavailable** means the GUI could calculate κ but lacked participant identities, had fewer than two participants, or obtained fewer than 1,950 usable samples. This cutoff limits discarded samples to 2.5%, the size of one tail of the interval.

The method assumes independent participants. With few participants or rare verdicts, the interval can be unstable or too narrow. Even `1.00 [1.00, 1.00]` only reflects the observed ratings. It does not guarantee future agreement or exact 95% coverage. For background on agreement with clustered observations, see [Vanbelle (2019)](https://doi.org/10.1177/0962280218794733).

### Read the ratings table

The export has one header and one row for each current visit, immediately followed by its actual ASL runs. It replaces the old visit-only CSV columns and statistics footer.

- **Subject**, **Session** and **Run** retain the inventory labels and leading zeros; Run is blank for a visit and canonical for an ASL run. **Scan files** lists actual dataset-relative image paths, separated by literal newlines inside one quoted cell. Visit rows contain associated anatomy and separate M0 images; run rows contain that run's ASL images. Several echoes do not create extra ratings rows. Paths are relative to the project root for BIDS-direct projects or `rawdata` for converted projects; no missing image or session directory is inferred.
- Each reviewer has adjacent **verdict**, **reason** and **comments** columns, labeled with their ordinal and current name. Their accepted originals remain separate, even when two reviewers share a name. Unrated cells are blank.
- **Initial agreement** is `unanimous` or `split` only when every registered reviewer has rated the eligible unit; it compares statuses, not reasons. It is blank with one reviewer. **Final verdict** uses that unit's explicit resolution, otherwise the unanimous or sole status. **Resolution reason** and **Resolution comments** come only from an explicit adjudication.

For example, both reviewers can pass the visit, both fail run 1 for different reasons, and split on run 2. The rows retain those independent originals. Adjudicating run 2 changes only its final verdict and resolution text, not initial agreement or either sibling decision. No Info and incomplete units retain stored originals but leave all four final columns blank, even if a resolution remains stored. A ready No Info-only inventory can be exported without any ratings; Markdown and HTML still require a stored verdict.

The table has no QC metrics, counts or aggregate footer. Read Preview, Markdown or HTML for visit-level statistics. Review exports before sharing: the table contains participant identifiers, filenames and reviewer comments. Other exports can reveal sensitive details through group labels or study settings. Redaction of known processing paths is not de-identification. Also check screenshots and logs for participant labels, image content, or local paths before sharing.

For a worked review and resolution, see [Review the Penn LEAD visits](../tutorials/penn-lead/manifest.md).
