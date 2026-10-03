// Exercises the live SQL/API flow for community visibility expiry and rejected-report retention using temporary or mocked test fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const sql = require("mssql");
const { getPool } = require("../../Connection");
const { setupDatabase } = require("../../Database/setup");
const { staffFixture, purgeFixture } = require("../helpers/accounts");
const { signupFixture } = require("../helpers/signup-fixture");
const { removeExpiredReports } = require("../../Reports/lifecycle");
const app = require("../../server");

test("community expiry is staff-only and rejection retention starts at review", /* Check that community expiry is staff-only and rejection retention starts at review. */ async (t) => {
  const register = signupFixture(t);
  await setupDatabase();
  const pool = await getPool();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const users = [];
  // Fetch an API route for a test session and assert a successful response.
  async function get(route, token) {
    const response = await fetch(base + route, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    assert.equal(response.status, 200);
    return response.json();
  }
  try {
    for (let i = 0; i < 3; i++) {
      const response = await register(base, { UserName: "Lifecycle fixture", Email: `lifecycle-${randomUUID()}@example.com`, Password: "test-password123" });
      assert.equal(response.status, 201);
      users.push(await response.json());
    }
    const [owner, citizen, personnel] = users;
    await staffFixture(pool, personnel, "personnel");
    // Create controlled fixture data for the scenarios in this test.
    async function fixture(status, createdMinutes, reviewedMinutes = null, master = null) {
      return (await pool.request().input("owner", sql.Int, owner.user.User_ID)
        .input("status", sql.VarChar(10), status).input("created", sql.Int, createdMinutes)
        .input("reviewed", sql.Int, reviewedMinutes).input("master", sql.Int, master)
        .query(`INSERT INTO dbo.Reports
          (User_ID, Latitude, Longitude, Description, Severity, Status, Created_At, Reviewed_At, Master_Report_ID)
          OUTPUT INSERTED.Report_ID VALUES (@owner, -48, -113, 'Lifecycle fixture', 'Low', @status,
            DATEADD(MINUTE, -@created, SYSDATETIMEOFFSET()), DATEADD(MINUTE, -@reviewed, SYSDATETIMEOFFSET()), @master)`)).recordset[0].Report_ID;
    }
    const recent = await fixture("Pending", 3 * 1440 - 1);
    const boundary = await fixture("Pending", 3 * 1440);
    const old = await fixture("Pending", 5 * 1440);
    const unknown = await fixture("Pending", null);
    const verified = await fixture("Verified", 10 * 1440, 5 * 1440);
    const duplicate = await fixture("Pending", 1, null, old);
    for (const token of [owner.token, citizen.token]) {
      const ids = (await get("/reports", token)).map((row) => row.Report_ID);
      assert.ok(ids.includes(recent));
      assert.ok(ids.includes(verified));
      for (const id of [boundary, old, unknown, duplicate]) assert.ok(!ids.includes(id));
    }
    const mine = (await get("/reports/mine", owner.token)).map((row) => row.Report_ID);
    assert.ok(mine.includes(recent));
    for (const id of [boundary, old, unknown]) assert.ok(!mine.includes(id));
    const staff = (await get("/reports", personnel.token)).map((row) => row.Report_ID);
    const queue = (await get("/reports/pending", personnel.token)).map((row) => row.Report_ID);
    for (const id of [recent, boundary, old, unknown]) {
      assert.ok(staff.includes(id));
      assert.ok(queue.includes(id));
    }
    const guest = (await get("/reports")).map((row) => row.Report_ID);
    assert.ok(guest.includes(verified));
    assert.ok(!guest.includes(recent));

    const countable = await fixture("Rejected", 1, 0);
    const retained = await fixture("Rejected", 10 * 1440, 24 * 60 - 1);
    const expired = await fixture("Rejected", 10 * 1440, 0);
    const expiredChild = await fixture("Rejected", 10 * 1440, 0, expired);
    const survivingChild = await fixture("Pending", 1, null, expired);
    const expiredSibling = await fixture("Rejected", 10 * 1440, 0, recent);
    const legacy = await fixture("Rejected", 0);
    const undated = await fixture("Rejected", null);
    await pool.request().query(`UPDATE dbo.Reports SET Reviewed_At = DATEADD(HOUR, -24, SYSDATETIMEOFFSET())
      WHERE Report_ID IN (${expired}, ${expiredChild}, ${expiredSibling});
      UPDATE dbo.Reports SET Created_At = DATEADD(HOUR, -24, SYSDATETIMEOFFSET()) WHERE Report_ID = ${legacy};
      INSERT INTO dbo.Report_Actions (Report_ID, Actor_User_ID, Action_Type, New_Status)
        SELECT Report_ID, User_ID, 'Submit', 'Pending' FROM dbo.Reports WHERE Report_ID = ${expired};
      INSERT INTO dbo.Report_Conditions (Report_ID, Condition_Type) VALUES (${expired}, 'Pothole');`);
    for (const token of [undefined, owner.token, citizen.token, personnel.token]) {
      const map = await get("/reports", token);
      assert.ok(map.every((row) => row.Status !== "Rejected"), "Rejected reports never appear on maps");
    }
    // API reads also clean expired rejections, even without the background worker.
    const history = (await get("/reports/mine", owner.token)).map((row) => row.Report_ID);
    assert.ok(history.includes(retained));
    assert.ok(history.includes(undated));
    const rows = (await pool.request().input("owner", sql.Int, owner.user.User_ID)
      .query("SELECT * FROM dbo.Reports WHERE User_ID = @owner")).recordset;
    for (const id of [expired, expiredChild, expiredSibling, legacy]) {
      assert.ok(!rows.some((row) => row.Report_ID === id));
      assert.ok(!history.includes(id));
    }
    assert.equal(rows.find((row) => row.Report_ID === survivingChild).Master_Report_ID, null);
    assert.equal(rows.find((row) => row.Report_ID === recent).Revision, 1);
    for (const table of ["Report_Actions", "Report_Conditions"]) {
      assert.equal((await pool.request().query(`SELECT * FROM dbo.${table} WHERE Report_ID = ${expired}`)).recordset.length, 0);
    }
    assert.equal((await fetch(`${base}/reports/${expired}/actions`, { headers: { Authorization: `Bearer ${owner.token}` } })).status, 404);
    assert.ok(rows.some((row) => row.Report_ID === old), "Pending expiry never deletes reports");
    assert.ok(rows.some((row) => row.Report_ID === countable), "Cleanup must retain every report inside the rate-limit window");
    assert.equal(await removeExpiredReports(pool), 0, "Cleanup is repeatable");
    const detected = rows.find((row) => row.Report_ID === undated).Rejection_Detected_At;
    assert.ok(detected instanceof Date);
    await setupDatabase();
    assert.equal((await pool.request().query(`SELECT Rejection_Detected_At FROM dbo.Reports WHERE Report_ID = ${undated}`))
      .recordset[0].Rejection_Detected_At.getTime(), detected.getTime(), "Setup never resets retention");
    await pool.request().query(`UPDATE dbo.Reports SET Rejection_Detected_At = DATEADD(HOUR, -24, SYSDATETIMEOFFSET())
      WHERE Report_ID = ${undated}`);
    assert.ok(!(await get("/reports/mine", owner.token)).some((row) => row.Report_ID === undated), "Undated rejections expire after first detection");
  } finally {
    for (const email of users.map((u) => u.user.Email)) await purgeFixture(pool, email);
    await new Promise((resolve) => server.close(resolve));
    await pool.close();
  }
});
