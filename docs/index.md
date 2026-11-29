# ExploreASL GUI documentation

ExploreASL GUI is a desktop app for setting up, running, and reviewing ExploreASL projects. ExploreASL turns arterial spin labeling (ASL) MRI scans into maps that estimate cerebral blood flow (CBF).

[![ExploreASL GUI shows axial and coronal blood flow maps with registration outlines.](images/manifest/asl-report-overview.png)](guide/manifest.md#qc-selection)

## Start here

[Install and set up ExploreASL GUI](setup.md). You need the desktop app and a separate way to run ExploreASL.

Work on a copy of your data. The app writes project settings and results to the project folder.

## GUI guide

Use these pages to look up the part of the app you are using. You do not need either tutorial dataset.

- [Import](guide/import.md). Convert original DICOM files or open a dataset already organized in Brain Imaging Data Structure (BIDS) format.
- [Parameters](guide/parameters.md). Check the settings ExploreASL will use to process your scans.
- [Processing](guide/processing.md). Run Structural, ASL, and Population analysis. Check progress, results, and errors.
- [Visualization](guide/visualization.md). Open a table of measurements, make a plot, and inspect blood flow maps.
- [Manifest](guide/manifest.md). Record quality control decisions, resolve disagreements, and preview or export a record of the study settings and review.

## Tutorials

Follow a worked example if you want to learn by doing.

- [Penn LEAD: work with BIDS data](tutorials/penn-lead/index.md). Import a public dataset, see what a completed run looks like, plot measurements, and practice a two-reviewer quality control review. You can stop after import if you do not have the ExploreASL build used for processing.
- [Import original DICOM scans](tutorials/dicom.md). See what a scanner export folder looks like, how to tell the app what each folder means, and where the converted files go. No download needed.
