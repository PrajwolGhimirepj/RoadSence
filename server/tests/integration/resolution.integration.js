// Exercise resolution permissions, group consistency and map expiry against SQL/API fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const sql = require("mssql");
const { getPool } = require("../../Connection");
const { setupDatabase } = require("../../Database/setup");
const { staffFixture, purgeFixture } = require("../helpers/accounts");
const { signupFixture } = require("../helpers/signup-fixture");
const app = require("../../server");

test("only personnel resolve groups, which are deleted with their history after 24 hours", async (t) => {
  const register = signupFixture(t);
  process.env.MAIL_USER = "";
  process.env.MAIL_PASS = "";
  await setupDatabase();
  const pool = await getPool();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const users = [];
  const body = { Latitude: -47, Longitude: -112, Description: "Resolution fixture", Severity: "Low", Condition_Type: "Pothole" };
  async function request(route, token, method = "GET", body) {
    const response = await fetch(base + route, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, data: await response.json() };
  }
  async function rows(route, token) {
    const result = await request(route, token);
    assert.equal(result.status, 200, JSON.stringify(result.data));
    return result.data;
  }
  try {
    for (let i = 0; i < 4; i++) {
      const response = await register(base, { UserName: "Resolution fixture", Email: `resolve-${randomUUID()}@example.com`, Password: "test-password123" });
      assert.equal(response.status, 201);
      users.push(await response.json());
    }
    const [owner, other, staff, admin] = users;
    await staffFixture(pool, staff, "personnel");
    await staffFixture(pool, admin, "admin");
    const original = await request("/reports", owner.token, "POST", body);
    const child = await request("/reports", other.token, "POST", body);
    assert.equal(original.status, 201);
    assert.equal(child.status, 201);
    const id = original.data.Report_ID;
    assert.equal(child.data.Master_Report_ID, id);
    const decide = (reportID, token, Status, Revision) => request(`/reports/${reportID}/status`, token, "PATCH", { Status, Revision });
    assert.equal((await request("/reports/verified")).status, 401);
    assert.equal((await request("/reports/verified", owner.token)).status, 403);
    assert.equal((await decide(id, owner.token, "Resolved", 1)).status, 403);
    for (const status of ["Verified", "Rejected", "Resolved"]) {
      assert.equal((await decide(id, admin.token, status, 1)).status, 403, "Admins cannot change report status");
    }
    assert.equal((await decide(id, staff.token, "Resolved", 1)).status, 409, "Pending reports cannot be resolved");
    const pending = (await rows("/reports/pending", staff.token)).find((r) => r.Report_ID === id);
    const verified = await decide(id, staff.token, "Verified", pending.Revision);
    assert.equal(verified.status, 200);
    const queue = (await rows("/reports/verified", staff.token)).find((r) => r.Report_ID === id);
    assert.equal(queue.Duplicates[0].Report_ID, child.data.Report_ID);
    assert.ok((await rows("/reports/verified", admin.token)).some((r) => r.Report_ID === id));
    assert.equal((await decide(id, staff.token, "Resolved", -1)).status, 400);
    assert.equal((await decide(id, staff.token, "Resolved", pending.Revision)).status, 409);
    assert.equal((await decide(child.data.Report_ID, staff.token, "Resolved", queue.Revision)).status, 409);
    const decisions = await Promise.all([
      decide(id, staff.token, "Resolved", queue.Revision),
      decide(id, staff.token, "Resolved", queue.Revision),
    ]);
    assert.deepEqual(decisions.map((r) => r.status).sort(), [200, 409]);
    const saved = decisions.find((r) => r.status === 200).data;
    assert.equal(saved.Status, "Resolved");
    assert.ok(saved.Resolved_At);
    assert.equal(saved.Reviewed_At, verified.data.Reviewed_At, "Resolution preserves the verification date");
    assert.deepEqual(new Set(saved.Reviewed_Report_IDs), new Set([id, child.data.Report_ID]));
    for (const route of ["/reports/pending", "/reports/verified"]) {
      assert.ok(!(await rows(route, staff.token)).some((r) => r.Report_ID === id));
    }
    for (const [account, reportID] of [[owner, id], [other, child.data.Report_ID]]) {
      const report = (await rows("/reports/mine", account.token)).find((r) => r.Report_ID === reportID);
      assert.equal(report.Status, "Resolved");
      assert.equal(report.Resolved_At, saved.Resolved_At);
      const history = await rows(`/reports/${reportID}/actions`, account.token);
      assert.deepEqual(history.map(({ Status }) => Status), ["Resolved", "Verified", "Pending"]);
    }
    for (const minutes of [0, 1439, 1440, 1441]) {
      await pool.request().input("id", sql.Int, id).input("minutes", sql.Int, minutes).query(`
        UPDATE dbo.Reports SET Resolved_At = DATEADD(MINUTE, -@minutes, SYSDATETIMEOFFSET())
        WHERE Report_ID = @id OR Master_Report_ID = @id`);
      for (const token of [undefined, owner.token, other.token, staff.token, admin.token]) {
        assert.equal((await rows("/reports", token)).some((r) => r.Report_ID === id), minutes < 1440);
      }
    }
    await setupDatabase();
    for (const account of [owner, other]) {
      assert.ok(!(await rows("/reports/mine", account.token)).some((r) => r.Status === "Resolved"), "Expired resolved reports leave owner history");
    }
    for (const table of ["Reports", "Report_Actions", "Report_Conditions"]) {
      const remaining = await pool.request().input("id", sql.Int, id).input("child", sql.Int, child.data.Report_ID)
        .query(`SELECT Report_ID FROM dbo.${table} WHERE Report_ID IN (@id, @child)`);
      assert.equal(remaining.recordset.length, 0, `${table} rows must be physically deleted`);
    }
    assert.equal((await request(`/reports/${id}/actions`, owner.token)).status, 404);
    const newIssue = await request("/reports", owner.token, "POST", body);
    assert.equal(newIssue.status, 201);
    assert.equal(newIssue.data.Master_Report_ID, null, "New evidence cannot join a resolved group");
    const edited = await request(`/reports/${child.data.Report_ID}`, other.token, "PUT", { ...body, Latitude: -46 });
    assert.equal(edited.status, 404, "Expired reports cannot be reopened");
  } finally {
    for (const email of users.map((u) => u.user.Email)) await purgeFixture(pool, email);
    await new Promise((resolve) => server.close(resolve));
    await pool.close();
  }
});
