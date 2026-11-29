# Set up ExploreASL GUI

Before you create or open a project, tell the app where to find ExploreASL and what program to run it with. The app saves these settings as an execution profile.

## Install the software

Download a desktop installer from the [ExploreASL GUI releases page](https://github.com/MauricePasternak/ExploreASL-GUI/releases):

- **Windows:** Open the `.msi` file and follow the installer.
- **macOS:** Open the `.dmg` file for your Mac and drag the app to **Applications**. Choose `aarch64` for Apple silicon or `x64` for Intel. If macOS blocks the app on first launch and you downloaded it from the releases page above, open **System Settings**, choose **Privacy & Security**, and click **Open Anyway**.
- **Ubuntu or Debian:** Open the `.deb` file in your package installer, or run `sudo apt install ./filename.deb` with the name of the downloaded file.

The installer does not include ExploreASL or MATLAB. Follow the [ExploreASL installation guide](https://exploreasl.github.io/Documentation/latest/Tutorials-Install/) and check that MATLAB opens under your license. If your lab already has Apptainer or Singularity and a compatible ExploreASL container file (`.sif`), you can use those without installing MATLAB on your computer.

> The GUI guides describe the current development build. If you installed the public 0.1.2 release, some controls differ. The screenshots here show a Linux development build that also reports 0.1.2.

Open ExploreASL GUI and click **Open Settings** on the welcome screen. If the home screen already shows project choices, click the settings gear instead. Click any screenshot in this guide to see it at full size.

[![First launch of ExploreASL GUI, with the Open Settings button below the project types.](images/setup/welcome.png)](images/setup/welcome.png)

## Add an execution profile

1. In **Settings**, open **Execution Profiles** and click **Add Profile**.
2. Under **Type**, select **MATLAB**. Enter `MATLAB` in **Label** to match the tutorials. You can give the profile another name if it helps you find it later.
3. Click **Detect MATLAB** and choose an installation from the results. If nothing appears, use **Browse** beside **MATLAB path** to select the MATLAB program file, not its installation folder. Under **ExploreASL path**, use **Browse** to select the folder that contains `ExploreASL.m`.
4. Scroll down inside the form and click **Save Profile**. The form closes and the profile appears in the list. If it does not, read the error and check the field it names. Saving checks that the app can find the software. It does not test your MATLAB license or check whether ExploreASL can process your scans.

[![MATLAB profile form scrolled down to show MATLAB path, ExploreASL path, and Save Profile.](images/setup/matlab-profile.png)](images/setup/matlab-profile.png)

If you use a container instead, choose **Apptainer** under **Type** and enter a **Label**. Select the image file under **SIF path**. Use **Detect Apptainer** or **Browse** under **Apptainer path** to locate the Apptainer or Singularity program. Then click **Save Profile**. Choose a container that supports your operating environment and the scans you plan to process.

Click **Save & Close**. The home screen should now offer a choice to create or open a project. If **Execution profiles need attention** appears, edit a profile in **Settings** and check its paths. The app needs at least one valid profile even to open a project or review BIDS files.

## Use app settings and open projects

- **General** changes the theme and controls whether the GUI checks for updates at launch.
- **Execution Profiles** manages the programs the GUI uses for conversion and processing. You can save more than one profile and choose one when you run a module.
- **Import** controls the temporary DICOM staging folder and the delimiters used to split source folder names. See [Import scans](guide/import.md#import-original-scanner-files).

Under **Open project**, click **Choose project file** and select `project.easl` from the project folder. In the public 0.1.2 installer the button is **Open Project**. You can also open a project from **Recent projects**. If you copied the project and the app asks whether it was moved or copied, choose **Copied**. Keep the project folder together; `project.easl` holds the GUI settings, not the scans or processing results.

Use **Expand navigation** at the top of the project sidebar if it shows only icons. To start a new project instead, see [Import scans](guide/import.md).
