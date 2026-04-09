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

```bash
code --install-extension focus-explorer-0.1.0.vsix
```

## Build from source

```bash
npm install
npm run compile
npm run package
```
