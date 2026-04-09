import * as vscode from "vscode";

export interface FocusState {
  focusedPaths: string[];
  filteringEnabled: boolean;
}

const DEFAULT_STATE: FocusState = {
  focusedPaths: [],
  filteringEnabled: true,
};

export class FocusStore {
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChange = this._onDidChange.event;

  constructor(private readonly globalState: vscode.Memento & { setKeysForSync(keys: readonly string[]): void }) {}

  private key(workspaceUri: string): string {
    return `focus:${workspaceUri}`;
  }

  enableSync(workspaceUris: string[]): void {
    this.globalState.setKeysForSync(workspaceUris.map((uri) => this.key(uri)));
  }

  getState(workspaceUri: string): FocusState {
    return this.globalState.get<FocusState>(this.key(workspaceUri), { ...DEFAULT_STATE });
  }

  private async setState(workspaceUri: string, state: FocusState): Promise<void> {
    await this.globalState.update(this.key(workspaceUri), state);
    this._onDidChange.fire();
  }

  async addFocus(workspaceUri: string, relativePath: string): Promise<void> {
    const state = this.getState(workspaceUri);
    if (!state.focusedPaths.includes(relativePath)) {
      state.focusedPaths.push(relativePath);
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

  dispose(): void {
    this._onDidChange.dispose();
  }
}
