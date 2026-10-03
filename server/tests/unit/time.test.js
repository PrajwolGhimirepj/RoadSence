// Checks Nepal report time formatting and timestamp migration with Node assertions and controlled fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");

test("report dates use Nepal midnight and the Nepal clock", /* Check that report dates use Nepal midnight and the Nepal clock. */ async () => {
  const { formatReportTime } = await import("../../../shared/report-time.mjs");
  const now = new Date("2026-10-01T18:15:00Z"); // October 2, midnight in Nepal
  assert.equal(formatReportTime("2026-10-01T18:15:00Z", now), "Today, 12:00 AM NPT");
  assert.equal(formatReportTime("2026-10-01T18:14:59Z", now), "Yesterday, 11:59 PM NPT");
  assert.equal(formatReportTime("2026-10-01T00:00:00+05:45", now), "Yesterday, 12:00 AM NPT");
  assert.equal(formatReportTime("2026-09-30T18:14:59Z", now), "30 Sept 2026, 11:59 PM NPT");
  assert.equal(formatReportTime("2026-10-03T00:00:00+05:45", now), "3 Oct 2026, 12:00 AM NPT");
  assert.equal(formatReportTime(null, now), "");
  assert.equal(formatReportTime("invalid", now), "");
});

test("Yesterday works across month, year and leap day boundaries", /* Check that Yesterday works across month, year and leap day boundaries. */ async () => {
  const { formatReportTime } = await import("../../../shared/report-time.mjs");
  for (const [today, yesterday] of [
    ["2027-01-01", "2026-12-31"],
    ["2026-10-01", "2026-09-30"],
    ["2024-03-01", "2024-02-29"],
  ]) {
    assert.equal(formatReportTime(`${yesterday}T12:00:00+05:45`, new Date(`${today}T00:00:00+05:45`)),
      "Yesterday, 12:00 PM NPT");
  }
});
