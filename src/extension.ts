import * as vscode from "vscode";
import { FocusStore } from "./focusStore";
import { FocusTreeDataProvider, FocusTreeItem } from "./focusTreeDataProvider";
import { FocusDecorationProvider } from "./focusDecorationProvider";
import * as path from "path";

let treeView: vscode.TreeView<FocusTreeItem>;

export function activate(context: vscode.ExtensionContext): void {
  const store = new FocusStore();
  const provider = new FocusTreeDataProvider(store);

  store.watchConfigFile();

  treeView = vscode.window.createTreeView("focusExplorerView", {
    treeDataProvider: provider,
    showCollapseAll: true,
  });
  context.subscriptions.push(treeView);

  function updateTitle(): void {
    const folders = vscode.workspace.workspaceFolders ?? [];
    const anyDisabled = folders.some((f) => {
      const state = store.getState(f.uri.toString());
      return !state.filteringEnabled && state.focusedPaths.length > 0;
    });
    treeView.title = anyDisabled ? "Focus Explorer (disabled)" : "Focus Explorer";
  }
  store.onDidChange(updateTitle);
  updateTitle();

  // Focus Folder
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "focusExplorer.focusFolder",
      async (arg: vscode.Uri | FocusTreeItem) => {
        const uri = arg instanceof vscode.Uri ? arg : arg?.uri;
        if (!uri) return;

        const folder = vscode.workspace.getWorkspaceFolder(uri);
        if (!folder) return;

        const relativePath = path.posix.relative(
          folder.uri.fsPath, uri.fsPath
        ).split(path.sep).join("/");

        if (relativePath === "" || relativePath === ".") return;

        if (store.isFocused(folder.uri.toString(), relativePath)) {
          vscode.window.showInformationMessage(`"${relativePath}" is already focused.`);
          return;
        }

        await store.addFocus(folder.uri.toString(), relativePath);
      }
    )
  );

  // Unfocus Folder
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "focusExplorer.unfocusFolder",
      async (arg: vscode.Uri | FocusTreeItem) => {
        const uri = arg instanceof vscode.Uri ? arg : arg?.uri;
        if (!uri) return;

        const folder = vscode.workspace.getWorkspaceFolder(uri);
        if (!folder) return;

        const relativePath = path.posix.relative(
          folder.uri.fsPath, uri.fsPath
        ).split(path.sep).join("/");

        if (!store.isFocused(folder.uri.toString(), relativePath)) {
          vscode.window.showInformationMessage(`"${relativePath}" is not focused.`);
          return;
        }

        await store.removeFocus(folder.uri.toString(), relativePath);
      }
    )
  );

  // Clear All
  context.subscriptions.push(
    vscode.commands.registerCommand("focusExplorer.clearAll", async () => {
      const folders = vscode.workspace.workspaceFolders ?? [];
      for (const folder of folders) {
        await store.clearAll(folder.uri.toString());
      }
    })
  );

  // Toggle Enabled/Disabled
  context.subscriptions.push(
    vscode.commands.registerCommand("focusExplorer.toggleEnabled", async () => {
      const folders = vscode.workspace.workspaceFolders ?? [];
      for (const folder of folders) {
        await store.toggleEnabled(folder.uri.toString());
      }
    })
  );

  // Refresh
  context.subscriptions.push(
    vscode.commands.registerCommand("focusExplorer.refresh", () => {
      provider.refresh();
    })
  );

  // Open Config File
  context.subscriptions.push(
    vscode.commands.registerCommand("focusExplorer.openConfig", async () => {
      const configUri = store.getConfigUri();

      // Create the file if it doesn't exist
      try {
        await vscode.workspace.fs.stat(configUri);
      } catch {
        await vscode.workspace.fs.writeFile(configUri, Buffer.from("{}\n", "utf-8"));
      }

      await vscode.commands.executeCommand("vscode.open", configUri);
    })
  );

  // Reveal in Explorer
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "focusExplorer.revealInExplorer",
      async (item: FocusTreeItem) => {
        if (!item?.uri) return;
        await vscode.commands.executeCommand("revealInExplorer", item.uri);
      }
    )
  );

  // File decoration provider — shows badge on focused folders in Explorer
  const decorationProvider = new FocusDecorationProvider(store);
  context.subscriptions.push(
    vscode.window.registerFileDecorationProvider(decorationProvider)
  );

  // Focus current file's folder
  context.subscriptions.push(
    vscode.commands.registerCommand("focusExplorer.focusCurrentFileFolder", async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showInformationMessage("No active file.");
        return;
      }

      const fileUri = editor.document.uri;
      const folder = vscode.workspace.getWorkspaceFolder(fileUri);
      if (!folder) return;

      const fileRelPath = path.posix.relative(
        folder.uri.fsPath, fileUri.fsPath
      ).split(path.sep).join("/");

      const segments = fileRelPath.split("/");
      segments.pop(); // remove filename
      const parentRelPath = segments.join("/");

      if (!parentRelPath) return;

      if (store.isFocused(folder.uri.toString(), parentRelPath)) {
        vscode.window.showInformationMessage(`"${parentRelPath}" is already focused.`);
        return;
      }

      await store.addFocus(folder.uri.toString(), parentRelPath);
    })
  );

  // Quick pick — select focused folders
  context.subscriptions.push(
    vscode.commands.registerCommand("focusExplorer.selectFolders", async () => {
      const folders = vscode.workspace.workspaceFolders;
      if (!folders || folders.length === 0) return;

      // Gather all currently focused paths across workspace roots
      const allFocused: { label: string; workspaceUri: string; relativePath: string }[] = [];
      for (const folder of folders) {
        const state = store.getState(folder.uri.toString());
        for (const fp of state.focusedPaths) {
          const label = folders.length > 1 ? `${folder.name}/${fp}` : fp;
          allFocused.push({ label, workspaceUri: folder.uri.toString(), relativePath: fp });
        }
      }

      if (allFocused.length === 0) {
        vscode.window.showInformationMessage("No focused folders. Right-click a folder to focus it.");
        return;
      }

      const items = allFocused.map((f) => ({
        label: f.label,
        picked: true,
        workspaceUri: f.workspaceUri,
        relativePath: f.relativePath,
      }));

      const selected = await vscode.window.showQuickPick(items, {
        canPickMany: true,
        placeHolder: "Uncheck folders to unfocus them",
        title: "Focused Folders",
      });

      if (selected === undefined) return; // cancelled

      const selectedSet = new Set(selected.map((s) => `${s.workspaceUri}::${s.relativePath}`));

      for (const item of items) {
        const key = `${item.workspaceUri}::${item.relativePath}`;
        if (!selectedSet.has(key)) {
          await store.removeFocus(item.workspaceUri, item.relativePath);
        }
      }
    })
  );

  // Auto-reveal active file in Focus Explorer
  // Track last active file so we can reveal it when the panel becomes visible
  let pendingRevealUri: vscode.Uri | undefined;

  context.subscriptions.push(
    vscode.window.onDidChangeActiveTextEditor((editor) => {
      if (!editor) return;
      pendingRevealUri = editor.document.uri;
      if (treeView.visible) {
        const item = provider.resolveFileItem(editor.document.uri);
        if (item) {
          treeView.reveal(item, { select: true, focus: false, expand: true });
        }
      }
    })
  );

  // When the panel becomes visible, reveal the last active file
  // Use setTimeout(0) to let the tree render first, reducing visual jank
  context.subscriptions.push(
    treeView.onDidChangeVisibility((e) => {
      if (e.visible && pendingRevealUri) {
        const uri = pendingRevealUri;
        setTimeout(() => {
          const item = provider.resolveFileItem(uri);
          if (item) {
            treeView.reveal(item, { select: true, focus: false, expand: true });
          }
        }, 0);
      }
    })
  );

  // FileSystemWatcher
  setupWatchers(context, store, provider);
  store.onDidChange(() => setupWatchers(context, store, provider));

  context.subscriptions.push(store);
  context.subscriptions.push(provider);
}

let currentWatchers: vscode.FileSystemWatcher[] = [];

function setupWatchers(
  context: vscode.ExtensionContext,
  store: FocusStore,
  provider: FocusTreeDataProvider
): void {
  for (const w of currentWatchers) {
    w.dispose();
  }
  currentWatchers = [];

  const folders = vscode.workspace.workspaceFolders;
  if (!folders) return;

  for (const folder of folders) {
    const state = store.getState(folder.uri.toString());

    if (state.filteringEnabled && state.focusedPaths.length > 0) {
      for (const fp of state.focusedPaths) {
        const watcher = vscode.workspace.createFileSystemWatcher(
          new vscode.RelativePattern(folder, `${fp}/**`)
        );
        watcher.onDidCreate(() => provider.refresh());
        watcher.onDidDelete(() => provider.refresh());
        watcher.onDidChange(() => provider.refresh());
        currentWatchers.push(watcher);
        context.subscriptions.push(watcher);
      }
    } else {
      const watcher = vscode.workspace.createFileSystemWatcher(
        new vscode.RelativePattern(folder, "**")
      );
      watcher.onDidCreate(() => provider.refresh());
      watcher.onDidDelete(() => provider.refresh());
      watcher.onDidChange(() => provider.refresh());
      currentWatchers.push(watcher);
      context.subscriptions.push(watcher);
    }
  }
}

export function deactivate(): void {
  for (const w of currentWatchers) {
    w.dispose();
  }
  currentWatchers = [];
}
