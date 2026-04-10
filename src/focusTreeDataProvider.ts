import * as vscode from "vscode";
import * as path from "path";
import { FocusStore } from "./focusStore";
import { readDirectory, pathExists } from "./fileSystemHelper";

export enum PathRole {
  Ancestor = "ancestor",
  Focused = "focused",
  Descendant = "descendant",
  Unrelated = "unrelated",
}

export function classifyPath(relativePath: string, focusedPaths: string[]): PathRole {
  if (focusedPaths.length === 0) return PathRole.Unrelated;
  if (focusedPaths.includes(relativePath)) return PathRole.Focused;

  const prefix = relativePath === "" ? "" : relativePath + "/";
  const isAncestor = focusedPaths.some((fp) =>
    relativePath === "" ? true : fp.startsWith(prefix)
  );
  if (isAncestor) return PathRole.Ancestor;

  const isDescendant = focusedPaths.some((fp) =>
    relativePath.startsWith(fp + "/")
  );
  if (isDescendant) return PathRole.Descendant;

  return PathRole.Unrelated;
}

export interface FocusTreeItem {
  uri: vscode.Uri;
  relativePath: string;
  name: string;
  fileType: vscode.FileType;
  workspaceUri: string;
  missing?: boolean;
}

export class FocusTreeDataProvider implements vscode.TreeDataProvider<FocusTreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<FocusTreeItem | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private readonly store: FocusStore) {
    store.onDidChange(() => this.refresh());
  }

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: FocusTreeItem): vscode.TreeItem {
    if (element.missing) {
      const item = new vscode.TreeItem(element.name, vscode.TreeItemCollapsibleState.None);
      item.description = "(missing)";
      item.iconPath = new vscode.ThemeIcon("warning", new vscode.ThemeColor("problemsWarning.icon.foreground"));
      item.tooltip = `${element.relativePath} — folder no longer exists on disk. Right-click to unfocus.`;
      item.contextValue = "folderFocused";
      return item;
    }

    const isDir = element.fileType === vscode.FileType.Directory ||
      element.fileType === (vscode.FileType.Directory | vscode.FileType.SymbolicLink);

    const item = new vscode.TreeItem(
      element.uri,
      isDir ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None
    );

    item.label = element.name;
    item.resourceUri = element.uri;

    if (!isDir) {
      item.command = { command: "vscode.open", title: "Open File", arguments: [element.uri] };
    }

    const state = this.store.getState(element.workspaceUri);
    const role = state.focusedPaths.length > 0 && state.filteringEnabled
      ? classifyPath(element.relativePath, state.focusedPaths)
      : PathRole.Unrelated;

    if (isDir) {
      if (element.relativePath === "") {
        item.contextValue = "folderRoot";
      } else if (role === PathRole.Focused) {
        item.contextValue = "folderFocused";
      } else {
        item.contextValue = "folder";
      }
    } else {
      item.contextValue = role === PathRole.Focused ? "fileFocused" : "file";
    }

    return item;
  }

  async getChildren(element?: FocusTreeItem): Promise<FocusTreeItem[]> {
    if (!element) {
      const folders = vscode.workspace.workspaceFolders;
      if (!folders) return [];
      return folders.map((folder) => ({
        uri: folder.uri,
        relativePath: "",
        name: folder.name,
        fileType: vscode.FileType.Directory,
        workspaceUri: folder.uri.toString(),
      }));
    }

    const { workspaceUri, uri, relativePath } = element;
    const state = this.store.getState(workspaceUri);
    const isFiltering = state.filteringEnabled && state.focusedPaths.length > 0;

    if (!(await pathExists(uri))) return [];

    const entries = await readDirectory(uri);
    const children: FocusTreeItem[] = [];
    const seenFocusedChildren = new Set<string>();

    for (const entry of entries) {
      const childRelPath = relativePath === "" ? entry.name : relativePath + "/" + entry.name;
      const childUri = vscode.Uri.joinPath(uri, entry.name);
      const isDir = entry.type === vscode.FileType.Directory ||
        entry.type === (vscode.FileType.Directory | vscode.FileType.SymbolicLink);

      if (isFiltering) {
        const role = classifyPath(childRelPath, state.focusedPaths);
        if (role === PathRole.Focused) seenFocusedChildren.add(childRelPath);
        if (role === PathRole.Unrelated) continue;
        if (role === PathRole.Ancestor && !isDir) continue;
      }

      children.push({
        uri: childUri, relativePath: childRelPath, name: entry.name,
        fileType: entry.type, workspaceUri,
      });
    }

    if (isFiltering) {
      const prefix = relativePath === "" ? "" : relativePath + "/";
      for (const fp of state.focusedPaths) {
        if (!fp.startsWith(prefix)) continue;
        const remainder = fp.slice(prefix.length);
        const firstSegment = remainder.split("/")[0];
        const childRelPath = prefix + firstSegment;
        if (childRelPath === fp && !seenFocusedChildren.has(fp)) {
          const folder = vscode.workspace.workspaceFolders?.find(
            (f) => f.uri.toString() === workspaceUri
          );
          if (folder) {
            children.push({
              uri: vscode.Uri.joinPath(folder.uri, fp),
              relativePath: fp,
              name: fp.split("/").pop()!,
              fileType: vscode.FileType.Directory,
              workspaceUri,
              missing: true,
            });
          }
        }
      }
    }

    return children;
  }

  getParent(element: FocusTreeItem): FocusTreeItem | undefined {
    if (element.relativePath === "") return undefined;

    const segments = element.relativePath.split("/");
    segments.pop();
    const parentRelPath = segments.join("/");

    const folder = vscode.workspace.workspaceFolders?.find(
      (f) => f.uri.toString() === element.workspaceUri
    );
    if (!folder) return undefined;

    if (parentRelPath === "") {
      return {
        uri: folder.uri,
        relativePath: "",
        name: folder.name,
        fileType: vscode.FileType.Directory,
        workspaceUri: element.workspaceUri,
      };
    }

    return {
      uri: vscode.Uri.joinPath(folder.uri, parentRelPath),
      relativePath: parentRelPath,
      name: segments[segments.length - 1],
      fileType: vscode.FileType.Directory,
      workspaceUri: element.workspaceUri,
    };
  }

  /**
   * Build a FocusTreeItem for a file URI, if it's visible in the current tree.
   * Returns undefined if the file is outside focused subtrees.
   */
  resolveFileItem(fileUri: vscode.Uri): FocusTreeItem | undefined {
    const folder = vscode.workspace.getWorkspaceFolder(fileUri);
    if (!folder) return undefined;

    const workspaceUri = folder.uri.toString();
    const relativePath = path.posix.relative(
      folder.uri.fsPath, fileUri.fsPath
    ).split(path.sep).join("/");

    if (!relativePath || relativePath === ".") return undefined;

    const state = this.store.getState(workspaceUri);
    const isFiltering = state.filteringEnabled && state.focusedPaths.length > 0;

    if (isFiltering) {
      const role = classifyPath(relativePath, state.focusedPaths);
      if (role === PathRole.Unrelated || role === PathRole.Ancestor) {
        return undefined;
      }
    }

    return {
      uri: fileUri,
      relativePath,
      name: path.posix.basename(relativePath),
      fileType: vscode.FileType.File,
      workspaceUri,
    };
  }

  dispose(): void {
    this._onDidChangeTreeData.dispose();
  }
}
