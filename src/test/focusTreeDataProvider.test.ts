import * as assert from "assert";
import { classifyPath, PathRole } from "../focusTreeDataProvider";

suite("FocusTreeDataProvider — classifyPath", () => {
  const focusedPaths = ["src/components/auth", "src/pages/dashboard"];

  test("root is ancestor", () => {
    assert.strictEqual(classifyPath("", focusedPaths), PathRole.Ancestor);
  });

  test("direct ancestor is Ancestor", () => {
    assert.strictEqual(classifyPath("src", focusedPaths), PathRole.Ancestor);
    assert.strictEqual(classifyPath("src/components", focusedPaths), PathRole.Ancestor);
    assert.strictEqual(classifyPath("src/pages", focusedPaths), PathRole.Ancestor);
  });

  test("focused path is Focused", () => {
    assert.strictEqual(classifyPath("src/components/auth", focusedPaths), PathRole.Focused);
    assert.strictEqual(classifyPath("src/pages/dashboard", focusedPaths), PathRole.Focused);
  });

  test("child of focused is Descendant", () => {
    assert.strictEqual(classifyPath("src/components/auth/login", focusedPaths), PathRole.Descendant);
    assert.strictEqual(classifyPath("src/components/auth/login/form.ts", focusedPaths), PathRole.Descendant);
  });

  test("unrelated path is Unrelated", () => {
    assert.strictEqual(classifyPath("src/utils", focusedPaths), PathRole.Unrelated);
    assert.strictEqual(classifyPath("src/components/sidebar", focusedPaths), PathRole.Unrelated);
    assert.strictEqual(classifyPath("README.md", focusedPaths), PathRole.Unrelated);
  });

  test("empty focused paths: everything is Unrelated", () => {
    assert.strictEqual(classifyPath("src", []), PathRole.Unrelated);
    assert.strictEqual(classifyPath("", []), PathRole.Unrelated);
  });
});
