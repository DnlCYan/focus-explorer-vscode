import * as vscode from "vscode";
import * as path from "path";
import { FocusStore } from "./focusStore";

export class FocusDecorationProvider implements vscode.FileDecorationProvider {
  private readonly _onDidChangeFileDecorations = new vscode.EventEmitter<vscode.Uri | vscode.Uri[] | undefined>();
  readonly onDidChangeFileDecorations = this._onDidChangeFileDecorations.event;

  constructor(private readonly store: FocusStore) {
    store.onDidChange(() => this._onDidChangeFileDecorations.fire(undefined));
  }

  provideFileDecoration(uri: vscode.Uri): vscode.FileDecoration | undefined {
    const folder = vscode.workspace.getWorkspaceFolder(uri);
    if (!folder) return undefined;

    const workspaceUri = folder.uri.toString();
    const state = this.store.getState(workspaceUri);
    if (state.focusedPaths.length === 0) return undefined;

    const relativePath = path.posix.relative(
      folder.uri.fsPath, uri.fsPath
    ).split(path.sep).join("/");

    if (state.focusedPaths.includes(relativePath)) {
      return {
        badge: "\u2022",
        tooltip: "Focused in Focus Explorer",
        color: new vscode.ThemeColor("focusExplorer.focusedBadge"),
      };
    }

    return undefined;
  }
}
