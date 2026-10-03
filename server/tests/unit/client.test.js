// Checks browser API cancellation and response validation with Node assertions and controlled fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");

test("report loading preserves cancellation and rejects malformed successful responses", /* Check that report loading preserves cancellation and rejects malformed successful responses. */ async (t) => {
  const { getReports } = await import("../../Reports/client/api.mjs");
  const controller = new AbortController();
  const aborted = new DOMException("Aborted while reading response", "AbortError");
  const fetch = t.mock.method(globalThis, "fetch", async (_url, options) => {
    assert.equal(options.headers.Authorization, "Bearer fixture-token");
    assert.equal(options.signal, controller.signal);
    return { ok: true, status: 200, /* Return or record the JSON payload used by the test response. */ json: async () => { throw aborted; } };
  });
  await assert.rejects(getReports(controller.signal, "fixture-token"), (error) => error === aborted);
  fetch.mock.mockImplementation(async () => ({ ok: true, status: 200, /* Return or record the JSON payload used by the test response. */ json: async () => ({ error: "Unexpected object" }) }));
  await assert.rejects(getReports(), /Invalid report list/);
  fetch.mock.mockImplementation(async () => ({ ok: true, status: 200, /* Return or record the JSON payload used by the test response. */ json: async () => { throw new SyntaxError("Invalid JSON"); } }));
  await assert.rejects(getReports(), /Invalid server response/);
});
