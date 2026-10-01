const assert = require("node:assert/strict");
const { test } = require("node:test");
const valid = {
  Latitude: 27.7172,
  Longitude: 85.324,
  Description: "Large pothole",
  Severity: "High",
  Condition_Type: "Pothole",
  Image_Link: null,
};

test("report validation accepts coordinate boundaries and strips client-owned IDs", async () => {
  const { validateReport } = await import("../../shared/schema.mjs");
  for (const [Latitude, Longitude] of [
    [0, 0],
    [-90, -180],
    [90, 180],
  ]) {
    const { value, errors } = validateReport({
      ...valid,
      Latitude,
      Longitude,
      User_ID: 999,
      Report_ID: 2,
    });
    assert.deepEqual(errors, {});
    assert.equal(value.User_ID, undefined);
    assert.equal(value.Report_ID, undefined);
  }
});
test("invalid coordinates, condition arrays and unsupported severity are rejected", async () => {
  const { validateReport } = await import("../../shared/schema.mjs");
  for (const [field, values] of [
    [
      "Latitude",
      [undefined, null, "", "27", true, NaN, Infinity, 90.01, -90.01],
    ],
    ["Longitude", [180.01, -180.01, [], {}]],
    ["Description", ["", "  ", "a".repeat(2001), 1]],
    ["Severity", [null, "Critical", ["High"]]],
    ["Condition_Type", [null, "", ["Pothole", "Flooding"]]],
  ])
    for (const value of values)
      assert.ok(
        validateReport({ ...valid, [field]: value }).errors[field],
        `${field}: ${value}`,
      );
});
test("image links accept uploaded paths or HTTP(S) URLs, rejecting unsafe or oversized values", async () => {
  const { validImageLink } = await import("../../shared/schema.mjs");
  for (const value of [
    null,
    "",
    "https://example.com/road.jpg",
    "/api/images/abcdef-1234.png",
  ])
    assert.ok(validImageLink(value));
  for (const value of [
    "javascript:alert(1)",
    "data:image/svg+xml,<svg/>",
    "file:///etc/passwd",
    "https://user:pass@example.com",
    "https://example.com/" + "a".repeat(2048),
    {},
    "/api/images/../secret",
  ])
    assert.equal(validImageLink(value), false);
});
