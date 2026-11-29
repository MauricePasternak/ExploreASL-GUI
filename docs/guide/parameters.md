# Choose processing parameters

Open **Parameters** after [import](import.md) and before starting a run. The panel is titled **ExploreASL Processing Parameters**. It controls how ExploreASL processes the images and which measurements it reports. **Settings** instead holds app-wide choices such as [execution profiles](../setup.md#add-an-execution-profile).

Use your acquisition protocol, analysis plan, and ExploreASL version to choose values. The information icon beside each field explains what the field does and which units it expects. An optional field's hint is not a saved value. For example, an unset **M0 source** is not the same as selecting **Absent — skip M0 processing**. Some controls depend on other choices. Use **Show advanced** in a panel to see that panel's additional controls.

Switches are different: both **On** and **Off** explicitly override ExploreASL behavior. If **Review proposed switch choices** appears, review the displayed choices and click **Confirm missing switch choices** before processing. This fills only missing switches and preserves choices already saved in the project. Do not assume the displayed choices suit every acquisition.

The GUI saves accepted edits in `project.easl`. It writes `derivatives/ExploreASL/dataPar.json` when preparing a processing run, not when you edit a field. Changes made during processing apply on the next run. An error for an incomplete or invalid field means the app has not accepted that edit. Correct the field before saving or starting processing.

## Study, calibration & atlases

### General Settings

**Processing quality** offers **Normal processing** and **Low quality (fast try-out)**. Use the fast option to test whether a workflow starts, not as a substitute for your intended analysis. Metadata-grouping difference correction can use site information for a scanner correction during Population analysis. Read the warning before enabling it; it changes the analysis, not just the group labels. Advanced controls include temporary file cleanup, lesion filling, and automatic anatomical alignment.

### M0 Configuration

Cerebral blood flow (CBF) is the blood flow that ExploreASL estimates from ASL data. M0 is the reference signal used to calibrate that estimate. Under **M0 source**, you can choose a separate M0 scan, use the ASL control images, skip M0 processing, or provide a numeric calibration value. A numeric value is not an image. Choose an option only if it matches the data and analysis plan. Selecting a separate scan does not create a scan or fix its association with the ASL run.

This panel also controls background suppression, M0 scaling, and whether to align M0 to the ASL images. The pulse timing field appears when you choose **Use control as M0** and enter a positive pulse count. It takes milliseconds. Do not copy a value in seconds directly from a BIDS sidecar. The advanced section includes a legacy calibration option and a legacy repetition time field. The version referenced in the field help does not use the legacy repetition time field during processing.

### Atlases

An atlas defines brain regions for Population measurements. Choose **Brain atlases** for the regions you want to summarize. Check any non-commercial license restriction. For each selected atlas, you can choose tissue types to include and set a tissue probability threshold. That threshold is a number from zero to one, not a volume.

Advanced controls set region-of-interest (ROI) masks, the minimum region volume in mL, whether to include voxels from existing white matter hyperintensity maps, and which **Data types** to summarize. Choosing a data type does not create that image. For example, quantified CBF maps must already exist for Population to extract their statistics. Leaving the atlas picker unset does not explicitly select the atlas names shown as hints. Clearing a previously entered **Data types** list saves an explicit empty list, rather than restoring an unset value.

## Processing & quantification

### Quantification

Use this panel to choose how the ASL signal is converted to CBF. It offers one- and two-compartment models. Advanced controls cover tissue and blood constants and the use of an external quantification engine. If you enable external quantification, the GUI shows engine selection, optional smoothing and masking, model options, and cleanup. Your ExploreASL environment must support the selected engine; choosing it does not install or configure it. Review this switch for acquisitions with multiple post-labeling delays or echo times, because explicit **Off** overrides ExploreASL's data-dependent selection.

### ASL Processing

This panel controls motion correction, FSL TopUp distortion correction, whether to save a CBF time series, and native-space partial volume correction (PVC). PVC accounts for a voxel containing more than one tissue type. If you turn it on, its advanced kernel controls use voxels for the flat kernel and millimeters for the Gaussian kernel. TopUp needs a compatible acquisition and FSL setup. The **Off** choice overrides automatic selection based on scans acquired with reversed phase encoding.

Advanced controls cover how ASL and anatomical images are aligned, how motion spikes are handled, blood relaxation estimation, and which quantification steps to apply. Change the quantification steps only if you know which scaling or calibration the input data already has and which steps your analysis still needs.

### Structural

Turn on **Show advanced parameter sections** to reveal **Structural** and **Environment**. **Structural** controls anatomy processing choices, including alignment across repeated visits, normalization to standard space, tissue segmentation, resolution adjustment, and the algorithm for white matter hyperintensity segmentation. These choices do not create a missing anatomical image.

### Environment

This panel contains ExploreASL's tool discovery switches. **Auto-detect FSL** lets ExploreASL look for FSL if no directory is configured. The VABY switch exists for saved-project compatibility. In the ExploreASL 2.0.0 beta checkout described by the field help, choosing VABY still requires a configured VABY directory. Hiding **Structural** or **Environment** does not clear their saved settings.

Next, [run and check processing](processing.md). The [Penn LEAD processing tutorial](../tutorials/penn-lead/processing.md) shows protocol-specific choices for that dataset.
