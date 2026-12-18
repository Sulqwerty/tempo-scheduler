# Tempo Scheduler

Tempo Scheduler is a Windows desktop app for creating and managing scheduled tasks. It registers schedules with Windows Task Scheduler, so tasks can run even after Tempo Scheduler is closed.

## Preview

![Tempo Scheduler application preview](assets/tempo-preview.jpg)

## Features

- Schedule `.exe` and `.bat` programs, or `.dll` files with a compatible `rundll32` entry point.
- Run tasks once, daily, weekly, or monthly.
- Configure command-line arguments and a working directory.
- Run a task now, edit it, enable or disable it, duplicate it, or delete it.
- Export the task list to a JSON backup and import it later. Import merges tasks with the current list; conflicting names are renamed automatically.
- Increase or decrease the interface size, or reset it to the default.
- Keep task execution managed by Windows Task Scheduler after the app closes.

## Requirements

- Windows
- [Node.js](https://nodejs.org/) and npm
- [Rust](https://www.rust-lang.org/tools/install) (stable toolchain)
- Microsoft C++ Build Tools with the **Desktop development with C++** workload
- [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/#download-section)

WebView2 is included with Windows 10 version 1803 and later and Windows 11. Windows 10/11 is recommended. Windows 7 compatibility has not been verified for this application and may depend on the WebView2 runtime available on that system. See the [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/) for current setup details.

## Run in development

Clone the repository, open PowerShell in the project directory, and install the JavaScript dependencies:

```powershell
npm ci
```

Start the desktop development build:

```powershell
npm run tauri dev
```

If PowerShell cannot find Rust after installation, open a new terminal or add `%USERPROFILE%\.cargo\bin` to `PATH`.

## Build

Build the frontend:

```powershell
npm run build
```

Build the Windows application and installer bundles:

```powershell
npm run tauri build
```

The release executable is created at:

```text
src-tauri/target/release/scheduler.exe
```

Installer bundles, when successfully built, are placed under `src-tauri/target/release/bundle/`.

## Use the app

1. Select **Task baru** and choose an `.exe`, `.bat`, or `.dll` file.
2. For a DLL, enter an exported function compatible with `rundll32`.
3. Choose the schedule, date, time, and any optional arguments or working directory.
4. Save the task. Use the controls in its row to run, edit, duplicate, enable/disable, or delete it.
5. Use **Ekspor** to save a JSON backup, or **Impor** to merge tasks from a Tempo Scheduler backup.

When importing on another computer, program paths are carried over as written in the backup. Edit imported tasks if the programs are installed in different locations. The app reports tasks that could not be imported.

## How scheduling works

Tasks are registered with Windows Task Scheduler and run as the current signed-in Windows user. They remain registered when the Tempo Scheduler window closes. The app stores task details for displaying and managing them; Windows Task Scheduler handles their execution.

DLL support uses `rundll32`. The DLL must export an entry point compatible with that host, and its architecture must match the `rundll32` host used by Windows. Tasks run with the permissions of the configured user, so only schedule programs and scripts you trust.

## Data and backups

Tempo Scheduler stores task metadata in its application data folder and registers the corresponding task definitions with Windows Task Scheduler. Exported JSON files are intended for backup and import by Tempo Scheduler.
