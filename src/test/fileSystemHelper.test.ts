import * as assert from "assert";
import { matchesExcludePattern } from "../fileSystemHelper";

suite("fileSystemHelper", () => {
  suite("matchesExcludePattern", () => {
    test("matches simple name pattern", () => {
      const excludes = { "node_modules": true, ".git": true };
      assert.strictEqual(matchesExcludePattern("node_modules", excludes), true);
      assert.strictEqual(matchesExcludePattern(".git", excludes), true);
      assert.strictEqual(matchesExcludePattern("src", excludes), false);
    });

    test("matches **/ prefixed pattern", () => {
      const excludes = { "**/dist": true, "**/build": true };
      assert.strictEqual(matchesExcludePattern("dist", excludes), true);
      assert.strictEqual(matchesExcludePattern("build", excludes), true);
      assert.strictEqual(matchesExcludePattern("src", excludes), false);
    });

    test("disabled patterns are not excluded", () => {
      const excludes = { "node_modules": false };
      assert.strictEqual(matchesExcludePattern("node_modules", excludes), false);
    });

    test("empty excludes matches nothing", () => {
      assert.strictEqual(matchesExcludePattern("anything", {}), false);
    });
  });
});
