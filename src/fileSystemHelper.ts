import * as vscode from "vscode";

export interface DirEntry {
  name: string;
  type: vscode.FileType;
}

export function matchesExcludePattern(
  name: string,
  excludes: Record<string, boolean>
): boolean {
  for (const [pattern, enabled] of Object.entries(excludes)) {
    if (!enabled) continue;
    if (pattern === name) return true;
    if (pattern === `**/${name}`) return true;
  }
  return false;
}

export async function readDirectory(uri: vscode.Uri): Promise<DirEntry[]> {
  const excludes = vscode.workspace
    .getConfiguration("files", uri)
    .get<Record<string, boolean>>("exclude", {});

  const raw = await vscode.workspace.fs.readDirectory(uri);

  const entries: DirEntry[] = raw
    .filter(([name]) => !matchesExcludePattern(name, excludes))
    .map(([name, type]) => ({ name, type }));

  entries.sort((a, b) => {
    const aIsDir = a.type === vscode.FileType.Directory || a.type === (vscode.FileType.Directory | vscode.FileType.SymbolicLink);
    const bIsDir = b.type === vscode.FileType.Directory || b.type === (vscode.FileType.Directory | vscode.FileType.SymbolicLink);
    if (aIsDir && !bIsDir) return -1;
    if (!aIsDir && bIsDir) return 1;
    return a.name.localeCompare(b.name);
  });

  return entries;
}

export async function pathExists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}
