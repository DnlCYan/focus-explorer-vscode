import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";
import * as os from "os";

export const CONFIG_FILENAME = ".focus-explorer.json";

export function getConfigPath(): string {
  return path.join(os.homedir(), CONFIG_FILENAME);
}

export interface FocusState {
  focusedPaths: string[];
  filteringEnabled: boolean;
}

interface ConfigFile {
  [workspacePath: string]: FocusState;
}

const DEFAULT_STATE: FocusState = {
  focusedPaths: [],
  filteringEnabled: true,
};

export class FocusStore {
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChange = this._onDidChange.event;
  private watcher: fs.FSWatcher | undefined;
  private cache: ConfigFile | undefined;

  constructor() {}

  /**
   * Start watching the config file for external changes (manual edits).
   */
  watchConfigFile(): void {
    this.disposeWatcher();
    const configPath = getConfigPath();

    // Ensure parent directory exists (it's home, so it always does)
    // Watch the file if it exists, or watch for creation
    const dir = path.dirname(configPath);
    try {
      this.watcher = fs.watch(dir, (eventType, filename) => {
        if (filename === CONFIG_FILENAME) {
          this.cache = undefined;
          this._onDidChange.fire();
        }
      });
    } catch {
      // If watching fails, changes will still work — just no auto-reload on manual edits
    }
  }

  getConfigUri(): vscode.Uri {
    return vscode.Uri.file(getConfigPath());
  }

  /**
   * Normalize workspace URI to a stable key (use fsPath for readability in the JSON file).
   */
  private workspaceKey(workspaceUri: string): string {
    try {
      return vscode.Uri.parse(workspaceUri).fsPath;
    } catch {
      return workspaceUri;
    }
  }

  private readConfig(): ConfigFile {
    if (this.cache) return this.cache;

    const configPath = getConfigPath();
    try {
      const content = fs.readFileSync(configPath, "utf-8");
      this.cache = JSON.parse(content) as ConfigFile;
      return this.cache;
    } catch {
      this.cache = {};
      return this.cache;
    }
  }

  private async writeConfig(config: ConfigFile): Promise<void> {
    this.cache = config;
    const configPath = getConfigPath();
    const content = JSON.stringify(config, null, 2) + "\n";
    fs.writeFileSync(configPath, content, "utf-8");
    this._onDidChange.fire();
  }

  getState(workspaceUri: string): FocusState {
    const config = this.readConfig();
    const key = this.workspaceKey(workspaceUri);
    const state = config[key];
    if (!state) return { ...DEFAULT_STATE };
    return {
      focusedPaths: Array.isArray(state.focusedPaths) ? state.focusedPaths : [],
      filteringEnabled: typeof state.filteringEnabled === "boolean" ? state.filteringEnabled : true,
    };
  }

  private async setState(workspaceUri: string, state: FocusState): Promise<void> {
    const config = this.readConfig();
    const key = this.workspaceKey(workspaceUri);
    config[key] = state;
    await this.writeConfig(config);
  }

  async addFocus(workspaceUri: string, relativePath: string): Promise<void> {
    const state = this.getState(workspaceUri);
    if (!state.focusedPaths.includes(relativePath)) {
      state.focusedPaths.push(relativePath);
      state.focusedPaths.sort();
      await this.setState(workspaceUri, state);
    }
  }

  async removeFocus(workspaceUri: string, relativePath: string): Promise<void> {
    const state = this.getState(workspaceUri);
    state.focusedPaths = state.focusedPaths.filter((p) => p !== relativePath);
    await this.setState(workspaceUri, state);
  }

  async clearAll(workspaceUri: string): Promise<void> {
    const state = this.getState(workspaceUri);
    state.focusedPaths = [];
    await this.setState(workspaceUri, state);
  }

  async toggleEnabled(workspaceUri: string): Promise<void> {
    const state = this.getState(workspaceUri);
    state.filteringEnabled = !state.filteringEnabled;
    await this.setState(workspaceUri, state);
  }

  hasFocusedPaths(workspaceUri: string): boolean {
    return this.getState(workspaceUri).focusedPaths.length > 0;
  }

  isFocused(workspaceUri: string, relativePath: string): boolean {
    return this.getState(workspaceUri).focusedPaths.includes(relativePath);
  }

  isAncestorOfFocused(workspaceUri: string, relativePath: string): boolean {
    const prefix = relativePath === "" ? "" : relativePath + "/";
    return this.getState(workspaceUri).focusedPaths.some((fp) =>
      relativePath === "" ? true : fp.startsWith(prefix)
    );
  }

  isDescendantOfFocused(workspaceUri: string, relativePath: string): boolean {
    return this.getState(workspaceUri).focusedPaths.some((fp) =>
      relativePath.startsWith(fp + "/")
    );
  }

  private disposeWatcher(): void {
    if (this.watcher) {
      this.watcher.close();
      this.watcher = undefined;
    }
  }

  dispose(): void {
    this.disposeWatcher();
    this._onDidChange.dispose();
  }
}
