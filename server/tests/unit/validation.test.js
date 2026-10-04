// Checks report fields, conditions, coordinates and image-link validation with Node assertions and controlled fixtures.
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

test("report validation accepts coordinate boundaries and strips client-owned IDs", /* Check that report validation accepts coordinate boundaries and strips client-owned IDs. */ async () => {
  const { validateReport } = await import("../../../shared/schema.mjs");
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
test("invalid coordinates, unknown conditions and unsupported severity are rejected", /* Check that invalid coordinates, unknown conditions and unsupported severity are rejected. */ async () => {
  const { validateReport } = await import("../../../shared/schema.mjs");
  for (const [field, values] of [
    [
      "Latitude",
      [undefined, null, "", "27", true, NaN, Infinity, 90.01, -90.01],
    ],
    ["Longitude", [180.01, -180.01, [], {}]],
    ["Description", ["", "  ", "a".repeat(2001), 1]],
    ["Severity", [null, "Critical", ["High"]]],
    ["Condition_Type", [null, "", [], ["Pothole", "Invalid"], [1], "Pothole,", {}]],
  ])
    for (const value of values)
      assert.ok(
        validateReport({ ...valid, [field]: value }).errors[field],
        `${field}: ${value}`,
      );
});
test("multiple conditions normalize to a stable deduplicated list and legacy singles remain valid", /* Check that multiple conditions normalize to a stable deduplicated list and legacy singles remain valid. */ async () => {
  const { validateReport, CONDITIONS } = await import("../../../shared/schema.mjs");
  for (const Condition_Type of [["Flooding", "Pothole", "Pothole"], "Flooding, Pothole"]) {
    const result = validateReport({ ...valid, Condition_Type });
    assert.deepEqual(result.errors, {});
    assert.equal(result.value.Condition_Type, "Pothole, Flooding");
  }
  assert.deepEqual(validateReport({ ...valid, Condition_Type: CONDITIONS }).errors, {});
});
test("image links accept HTTP(S) URLs, rejecting local paths and unsafe or oversized values", /* Check that image links accept HTTP(S) URLs, rejecting local paths and unsafe or oversized values. */ async () => {
  const { validImageLink } = await import("../../../shared/schema.mjs");
  for (const value of [
    null,
    "",
    "https://example.com/road.jpg",
    "https://res.cloudinary.com/test/image/upload/v1/roadsense/reports/test.png",
  ])
    assert.ok(validImageLink(value));
  for (const value of [
    "javascript:alert(1)",
    "data:image/svg+xml,<svg/>",
    "file:///etc/passwd",
    "https://user:pass@example.com",
    "https://example.com/" + "a".repeat(2048),
    {},
    "/api/images/abcdef-1234.png",
    "/api/images/../secret",
  ])
    assert.equal(validImageLink(value), false);
});
