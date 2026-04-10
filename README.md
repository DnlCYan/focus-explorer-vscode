# Focus Explorer

A VS Code extension that provides a filtered mirror of the Explorer file tree. Focus on the folders you care about — everything else fades away.

## Features

- **Focus folders**: Right-click any folder → "Focus Folder" to pin it
- **Filtered tree**: Only focused folders and their full subtrees are shown, connected by minimal path scaffolding
- **No workspace changes**: Search/Find still works across everything
- **Toggle filtering**: Quick enable/disable without losing your focus list
- **Works in both panels**: Add/remove focuses from Explorer or Focus Explorer

## Usage

1. Open the Focus Explorer panel (funnel icon in the Activity Bar)
2. Right-click any folder → "Focus Folder"
3. The tree collapses to show only your focused folders
4. Right-click a focused folder → "Unfocus Folder" to remove it
5. Use the eye icon to toggle filtering on/off
6. Use "Focus Explorer: Clear All" from the command palette to reset

## Install

### Option 1: Download from GitHub Releases

1. Go to the [Releases page](https://github.com/DnlCYan/focus-explorer-vscode/releases)
2. Download the latest `.vsix` file
3. Install it:

```bash
code --install-extension focus-explorer-0.1.1.vsix
```

Or in VS Code: `Ctrl+Shift+P` → "Extensions: Install from VSIX..." → select the downloaded file.

### Option 2: Build from source

```bash
git clone https://github.com/DnlCYan/focus-explorer-vscode.git
cd focus-explorer-vscode
npm install
npm run compile
npm run package
code --install-extension focus-explorer-0.1.1.vsix
```
