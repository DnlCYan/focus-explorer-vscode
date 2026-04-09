import * as assert from "assert";
import { FocusStore, FocusState } from "../focusStore";

function createMockGlobalState(): {
  store: Map<string, unknown>;
  globalState: {
    get<T>(key: string, defaultValue: T): T;
    update(key: string, value: unknown): Promise<void>;
    setKeysForSync(keys: readonly string[]): void;
  };
} {
  const store = new Map<string, unknown>();
  return {
    store,
    globalState: {
      get<T>(key: string, defaultValue: T): T {
        return (store.get(key) as T) ?? defaultValue;
      },
      async update(key: string, value: unknown): Promise<void> {
        store.set(key, value);
      },
      setKeysForSync(_keys: readonly string[]): void {},
    },
  };
}

suite("FocusStore", () => {
  const workspaceUri = "file:///workspace/myproject";

  test("returns empty state when nothing stored", () => {
    const { globalState } = createMockGlobalState();
    const store = new FocusStore(globalState as any);
    const state = store.getState(workspaceUri);
    assert.deepStrictEqual(state.focusedPaths, []);
    assert.strictEqual(state.filteringEnabled, true);
  });

  test("addFocus adds a path and persists", async () => {
    const { globalState } = createMockGlobalState();
    const store = new FocusStore(globalState as any);
    await store.addFocus(workspaceUri, "src/components/auth");
    const state = store.getState(workspaceUri);
    assert.deepStrictEqual(state.focusedPaths, ["src/components/auth"]);
  });

  test("addFocus deduplicates", async () => {
    const { globalState } = createMockGlobalState();
    const store = new FocusStore(globalState as any);
    await store.addFocus(workspaceUri, "src/components/auth");
    await store.addFocus(workspaceUri, "src/components/auth");
    const state = store.getState(workspaceUri);
    assert.deepStrictEqual(state.focusedPaths, ["src/components/auth"]);
  });

  test("removeFocus removes a path", async () => {
    const { globalState } = createMockGlobalState();
    const store = new FocusStore(globalState as any);
    await store.addFocus(workspaceUri, "src/components/auth");
    await store.addFocus(workspaceUri, "src/utils/helpers");
    await store.removeFocus(workspaceUri, "src/components/auth");
    const state = store.getState(workspaceUri);
    assert.deepStrictEqual(state.focusedPaths, ["src/utils/helpers"]);
  });

  test("clearAll removes all paths", async () => {
    const { globalState } = createMockGlobalState();
    const store = new FocusStore(globalState as any);
    await store.addFocus(workspaceUri, "src/components/auth");
    await store.addFocus(workspaceUri, "src/utils/helpers");
    await store.clearAll(workspaceUri);
    const state = store.getState(workspaceUri);
    assert.deepStrictEqual(state.focusedPaths, []);
  });

  test("toggleEnabled flips the flag", async () => {
    const { globalState } = createMockGlobalState();
    const store = new FocusStore(globalState as any);
    assert.strictEqual(store.getState(workspaceUri).filteringEnabled, true);
    await store.toggleEnabled(workspaceUri);
    assert.strictEqual(store.getState(workspaceUri).filteringEnabled, false);
    await store.toggleEnabled(workspaceUri);
    assert.strictEqual(store.getState(workspaceUri).filteringEnabled, true);
  });

  test("isFocused checks path membership", async () => {
    const { globalState } = createMockGlobalState();
    const store = new FocusStore(globalState as any);
    await store.addFocus(workspaceUri, "src/components/auth");
    assert.strictEqual(store.isFocused(workspaceUri, "src/components/auth"), true);
    assert.strictEqual(store.isFocused(workspaceUri, "src/components"), false);
  });

  test("isAncestorOfFocused detects ancestors", async () => {
    const { globalState } = createMockGlobalState();
    const store = new FocusStore(globalState as any);
    await store.addFocus(workspaceUri, "src/components/auth");
    assert.strictEqual(store.isAncestorOfFocused(workspaceUri, "src/components"), true);
    assert.strictEqual(store.isAncestorOfFocused(workspaceUri, "src"), true);
    assert.strictEqual(store.isAncestorOfFocused(workspaceUri, ""), true);
    assert.strictEqual(store.isAncestorOfFocused(workspaceUri, "lib"), false);
  });

  test("isDescendantOfFocused detects descendants", async () => {
    const { globalState } = createMockGlobalState();
    const store = new FocusStore(globalState as any);
    await store.addFocus(workspaceUri, "src/components/auth");
    assert.strictEqual(store.isDescendantOfFocused(workspaceUri, "src/components/auth/login"), true);
    assert.strictEqual(store.isDescendantOfFocused(workspaceUri, "src/components"), false);
  });

  test("hasFocusedPaths returns false when empty", () => {
    const { globalState } = createMockGlobalState();
    const store = new FocusStore(globalState as any);
    assert.strictEqual(store.hasFocusedPaths(workspaceUri), false);
  });

  test("hasFocusedPaths returns true when non-empty", async () => {
    const { globalState } = createMockGlobalState();
    const store = new FocusStore(globalState as any);
    await store.addFocus(workspaceUri, "src/components");
    assert.strictEqual(store.hasFocusedPaths(workspaceUri), true);
  });

  test("onDidChange fires on add", async () => {
    const { globalState } = createMockGlobalState();
    const store = new FocusStore(globalState as any);
    let fired = false;
    store.onDidChange(() => { fired = true; });
    await store.addFocus(workspaceUri, "src/components");
    assert.strictEqual(fired, true);
  });
});
