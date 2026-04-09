import * as vscode from "vscode";
import { FocusStore } from "./focusStore";
import { FocusTreeDataProvider, FocusTreeItem } from "./focusTreeDataProvider";
import * as path from "path";

let treeView: vscode.TreeView<FocusTreeItem>;

export function activate(context: vscode.ExtensionContext): void {
  const store = new FocusStore(context.globalState);
  const provider = new FocusTreeDataProvider(store);

  const workspaceUris = (vscode.workspace.workspaceFolders ?? []).map(
    (f) => f.uri.toString()
  );
  store.enableSync(workspaceUris);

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
