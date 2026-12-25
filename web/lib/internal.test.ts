import { test } from "node:test";
import assert from "node:assert/strict";
import { isInternalBrowser } from "./internal";

test("only a browser with the exact cookie is skipped", () => {
  const g = globalThis as { document?: unknown };
  assert.equal(isInternalBrowser(), false); // on the server
  for (const [cookie, expected] of [["", false], ["bf_internal=1", true], ["a=b; bf_internal=1; c=d", true], ["bf_internal=0", false], ["xbf_internal=1", false]] as const) {
    g.document = { cookie };
    assert.equal(isInternalBrowser(), expected, cookie);
  }
  delete g.document;
});
