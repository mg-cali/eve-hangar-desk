import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { eveCallbackErrorPage, jsonForInlineScript } from "./callback-page.ts";

describe("jsonForInlineScript", () => {
  it("escapes a script-closing sequence", () => {
    const encoded = jsonForInlineScript('</script><script>alert(1)</script>');
    assert.equal(encoded.includes("</"), false);
    assert.match(encoded, /\\u003c/);
  });
});

describe("eveCallbackErrorPage", () => {
  it("does not let error_description break out of the script", () => {
    const html = eveCallbackErrorPage('</script><script>alert(1)</script>');
    assert.equal(html.toLowerCase().split("<script").length - 1, 1);
    assert.match(html, /\\u003c\/script>/);
  });
});
