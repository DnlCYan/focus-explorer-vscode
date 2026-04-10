import * as assert from "assert";
import { FocusStore } from "../focusStore";

suite("FocusStore — path query methods", () => {
  const workspaceUri = "file:///workspace/myproject";

  // These tests exercise the pure logic methods (isFocused, isAncestorOfFocused, etc.)
  // by pre-populating state via the cache. File I/O is not tested here since
  // it requires a real workspace (integration test territory).

  function createStoreWithState(focusedPaths: string[], filteringEnabled = true): FocusStore {
    const store = new FocusStore();
    // Inject state into cache via internal method workaround:
    // getState returns DEFAULT_STATE when no file exists, so we use addFocus
    // which writes to cache. For pure unit tests, we access the cache map directly.
    (store as any).cache.set(workspaceUri, { focusedPaths, filteringEnabled });
    return store;
  }

  test("isFocused returns true for focused path", () => {
    const store = createStoreWithState(["src/components/auth"]);
    assert.strictEqual(store.isFocused(workspaceUri, "src/components/auth"), true);
  });

  test("isFocused returns false for non-focused path", () => {
    const store = createStoreWithState(["src/components/auth"]);
    assert.strictEqual(store.isFocused(workspaceUri, "src/components"), false);
  });

  test("isAncestorOfFocused detects ancestors", () => {
    const store = createStoreWithState(["src/components/auth"]);
    assert.strictEqual(store.isAncestorOfFocused(workspaceUri, "src/components"), true);
    assert.strictEqual(store.isAncestorOfFocused(workspaceUri, "src"), true);
    assert.strictEqual(store.isAncestorOfFocused(workspaceUri, ""), true);
    assert.strictEqual(store.isAncestorOfFocused(workspaceUri, "lib"), false);
  });

  test("isDescendantOfFocused detects descendants", () => {
    const store = createStoreWithState(["src/components/auth"]);
    assert.strictEqual(store.isDescendantOfFocused(workspaceUri, "src/components/auth/login"), true);
    assert.strictEqual(store.isDescendantOfFocused(workspaceUri, "src/components"), false);
  });

  test("hasFocusedPaths returns false when empty", () => {
    const store = createStoreWithState([]);
    assert.strictEqual(store.hasFocusedPaths(workspaceUri), false);
  });

  test("hasFocusedPaths returns true when non-empty", () => {
    const store = createStoreWithState(["src/components"]);
    assert.strictEqual(store.hasFocusedPaths(workspaceUri), true);
  });

  test("getState returns default when no cache", () => {
    const store = new FocusStore();
    const state = store.getState("file:///nonexistent");
    assert.deepStrictEqual(state.focusedPaths, []);
    assert.strictEqual(state.filteringEnabled, true);
  });
});
