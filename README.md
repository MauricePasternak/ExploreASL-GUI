# ExploreASL GUI

ExploreASL GUI lets you analyze arterial spin labeling MRI scans without writing
code or using the command line. You can import scans, choose processing settings
and run ExploreASL to estimate cerebral blood flow. Your team can compare blood
flow maps across visits and record which scans pass quality control.

[![Cerebral blood flow maps with white matter outlines for checking alignment.](docs/images/manifest/asl-report-overview.png)](docs/guide/manifest.md#qc-selection)

## Getting started

These steps assume you have a licensed copy of MATLAB. If your lab uses Apptainer,
follow the [setup guide](docs/setup.md) instead.

1. [Download ExploreASL GUI from Releases](https://github.com/MauricePasternak/ExploreASL-GUI/releases).
   Under **Assets**, choose `.msi` for Windows, `.dmg` for macOS or `.deb` for Ubuntu or Debian.
   Open the file to install the app.
2. [Install ExploreASL](https://exploreasl.github.io/Documentation/latest/Tutorials-Install/) separately.
   The desktop app uses it to process your scans.
3. Open ExploreASL GUI and click **Open Settings**. Under **Execution Profiles**,
   click **Add Profile**. Choose **MATLAB** and enter a label such as "Lab computer".
4. Click **Detect MATLAB** and select your installation. Under **ExploreASL path**,
   select the folder that contains `ExploreASL.m`. Click **Save Profile**, then **Save & Close**.

Start with a copy of your scans. You can [import DICOM files from your scanner](docs/tutorials/dicom.md)
or [open a BIDS dataset](docs/guide/import.md#use-existing-bids-images).
The [user guide](docs/index.md) shows how to run the analysis and review the results.

### Try a sample dataset

To practice importing scans, download one visit from [Penn LEAD on OpenNeuro](https://openneuro.org/datasets/ds007116/versions/1.0.5).
The [tutorial](docs/tutorials/penn-lead/index.md) shows which files to choose and how to check the scan settings.
We used a modified version of ExploreASL to process these scans. You can see the results in the tutorial screenshots.

## Support and contributions

[Ask a question](https://github.com/MauricePasternak/ExploreASL-GUI/issues/new?template=question.yml),
[report a problem](https://github.com/MauricePasternak/ExploreASL-GUI/issues/new?template=bug_report.yml)
or [suggest a feature](https://github.com/MauricePasternak/ExploreASL-GUI/issues/new?template=feature_request.yml).
Reports are public. Keep scans and participant details private.

See [how to contribute](CONTRIBUTING.md) if you have a workflow to share or a correction to the guide.

## Citation and license

Cite [Maurice Pasternak, _ExploreASL GUI_](CITATION.cff) and include the version you used.
You can find the installed version under **Settings → General → Updates**.
If you have updated the app since processing your scans, check the [Software Manifest](docs/guide/manifest.md#preview--export) for the version recorded during processing.

If you processed scans with ExploreASL, also cite [Mutsaerts et al., 2020, _NeuroImage_](https://doi.org/10.1016/j.neuroimage.2020.117031).

ExploreASL GUI uses the [Apache License 2.0](LICENSE).
