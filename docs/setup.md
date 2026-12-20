# Set up ExploreASL GUI

Before you create or open a project, tell the app where to find ExploreASL and what program to run it with. The app saves these settings as an execution profile.

## Install the software

Open the latest version on the [Releases page](https://github.com/MauricePasternak/ExploreASL-GUI/releases). Under **Assets**, download the installer for your computer:

- **Windows:** Open the `.msi` file and follow the instructions.
- **macOS:** Choose the `.dmg` file marked `aarch64` for Apple silicon or `x64` for Intel. Open it and drag the app into **Applications**.
- **Ubuntu or Debian:** Open the `.deb` file with your software installer.

Record the versions of ExploreASL GUI and ExploreASL you use for your study.

Install ExploreASL separately. For MATLAB, follow the [ExploreASL installation guide](https://exploreasl.github.io/Documentation/latest/Tutorials-Install/) and check that MATLAB opens under your license. If your lab has Apptainer or Singularity and a compatible ExploreASL container file (`.sif`), you can use those without installing MATLAB on your computer.

Click **Open Settings** on the welcome screen. If the home screen already shows project choices, click the settings gear instead. Screenshots show a Linux development build and may differ from your screen. Click any screenshot to see it at full size.

[![First launch of ExploreASL GUI, with the Open Settings button below the project types.](images/setup/welcome.png)](images/setup/welcome.png)

## Add an execution profile

1. In **Settings**, open **Execution Profiles** and click **Add Profile**.
2. Under **Type**, select **MATLAB**. Enter a name in the required **Label** field. The tutorials use `MATLAB`.
3. Click **Detect MATLAB** and choose an installation from the results. If nothing appears, use **Browse** beside **MATLAB path** to select the MATLAB program file, not its installation folder. Under **ExploreASL path**, use **Browse** to select the folder that contains `ExploreASL.m`.
4. Scroll down inside the form and click **Save Profile**. The form closes and the profile appears in the list. If it does not, read the error and check the field it names. Saving checks that the app can find the software. It does not test your MATLAB license or check whether ExploreASL can process your scans.

[![MATLAB profile form scrolled down to show MATLAB path, ExploreASL path, and Save Profile.](images/setup/matlab-profile.png)](images/setup/matlab-profile.png)

If you use a container instead, choose **Apptainer** under **Type** and enter a **Label**. Select the image file under **SIF path**. Use **Detect Apptainer** or **Browse** under **Apptainer path** to locate the Apptainer or Singularity program. Then click **Save Profile**. Choose a container that supports your operating environment and the scans you plan to process.

Click **Save & Close**. The home screen should now offer a choice to create or open a project. If **Execution profiles need attention** appears, edit a profile in **Settings** and check its paths. The app needs at least one valid profile even to open a project or review BIDS files.

## Use app settings and open projects

- **General** changes the theme and controls whether the GUI checks for updates at launch.
- **Execution Profiles** manages the programs the GUI uses for conversion and processing. You can save more than one profile and choose one when you run a module.
- **Import** controls the temporary DICOM staging folder and the delimiters used to split source folder names. See [Import scans](guide/import.md#import-original-scanner-files).

Under **Open project**, click **Choose project file** and select `project.easl` from the project folder. You can also open a project from **Recent projects**. If you copied the project and the app asks whether it was moved or copied, choose **Copied**. Keep the project folder together; `project.easl` holds the GUI settings, not the scans or processing results.

Use **Expand navigation** at the top of the project sidebar if it shows only icons. To start a new project instead, see [Import scans](guide/import.md).
