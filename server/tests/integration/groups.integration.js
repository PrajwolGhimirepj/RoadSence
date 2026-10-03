// Exercises the live SQL/API flow for duplicate groups, review revisions, notifications and deletion using temporary or mocked test fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const sql = require("mssql");
const { getPool } = require("../../Connection");
const { setupDatabase } = require("../../Database/setup");
const { setAccountRole } = require("../../Database/account-role");
const { signupFixture } = require("../helpers/signup-fixture");

test("multi-condition groups, stale reviews, notifications, rejected history, edits and deletion", /* Check that multi-condition groups, stale reviews, notifications, rejected history, edits and deletion. */ async (t) => {
  const notifications = [];
  t.mock.method(require("../../Mail/mailer"), "notifyReporter", async (_pool, report) => notifications.push(report));
  const app = require("../../server");
  const register = signupFixture(t);
  await setupDatabase();
  const pool = await getPool();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const emails = Array.from({ length: 4 }, () => `groups-${randomUUID()}@example.com`);
  // Send a fixture API request and return its response details for assertions.
  async function request(route, token, body, method = body ? "POST" : "GET") {
    const response = await fetch(base + route, { method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, data: response.status === 204 ? null : await response.json() };
  }
  const body = { Latitude: -64.54321, Longitude: -146.54321, Condition_Type: ["Pothole", "Flooding"], Description: "Grouping fixture", Severity: "High" };
  try {
    const users = [];
    for (const Email of emails) {
      const result = await register(base, { UserName: "Group fixture", Email, Password: "test-password123" });
      assert.equal(result.status, 201);
      users.push(await result.json());
    }
    const [owner, other, staff, admin] = users;
    await setAccountRole(pool, staff.user.Email, "personnel");
    await setAccountRole(pool, admin.user.Email, "admin");
    for (const user of users) await pool.request().input("id", sql.Int, user.user.User_ID)
      .query("UPDATE dbo.Users SET Created_At = DATEADD(DAY, -2, SYSUTCDATETIME()) WHERE User_ID = @id");
    // Create a fixture report and assert the expected creation response.
    const create = async (user, changes = {}) => {
      const result = await request("/reports", user.token, { ...body, ...changes });
      assert.equal(result.status, 201, JSON.stringify(result.data));
      return result.data;
    };
    // Load the fixture personnel account's pending report queue.
    const queue = async () => (await request("/reports/pending", staff.token)).data;
    const master = await create(owner);
    assert.equal(master.Condition_Type, "Pothole, Flooding");
    const duplicate = await create(other, { Condition_Type: "Flooding", Latitude: body.Latitude + 0.0001 });
    assert.equal(duplicate.Master_Report_ID, master.Report_ID);
    const unrelated = await create(other, { Condition_Type: "Construction" });
    assert.equal(unrelated.Master_Report_ID, null);
    const distant = await create(other, { Latitude: body.Latitude + 0.01 });
    assert.equal(distant.Master_Report_ID, null);
    const before = (await queue()).find((r) => r.Report_ID === master.Report_ID);
    assert.equal(before.Duplicate_Count, 1);
    assert.equal(before.Duplicates[0].Report_ID, duplicate.Report_ID);
    assert.ok(before.Revision > master.Revision);
    // Submit a fixture report review with the supplied status and revision.
    const review = (id, Status, Revision) => request(`/reports/${id}/status`, staff.token, { Status, Revision }, "PATCH");
    assert.equal((await review(master.Report_ID, "Verified", master.Revision)).status, 409);
    assert.equal((await review(duplicate.Report_ID, "Verified", duplicate.Revision)).status, 409);
    assert.ok(!(await request("/reports")).data.some((r) => r.Report_ID === master.Report_ID));
    const map = (await request("/reports", other.token)).data;
    assert.equal(map.find((r) => r.Report_ID === master.Report_ID).Reporter_Count, 2);
    assert.equal(map.find((r) => r.Report_ID === master.Report_ID).Is_Mine, 1);
    assert.ok(!map.some((r) => r.Report_ID === duplicate.Report_ID));
    assert.ok((await request("/reports/mine", other.token)).data.some((r) => r.Report_ID === duplicate.Report_ID));
    const verified = await review(master.Report_ID, "Verified", before.Revision);
    assert.equal(verified.status, 200);
    assert.deepEqual(new Set(verified.data.Reviewed_Report_IDs), new Set([master.Report_ID, duplicate.Report_ID]));
    assert.equal(notifications.length, 2);
    assert.ok((await request("/reports")).data.some((r) => r.Report_ID === master.Report_ID));

    const extra = await create(owner, { Condition_Type: "Pothole" });
    assert.equal(extra.Master_Report_ID, master.Report_ID);
    const reopened = (await queue()).find((r) => r.Report_ID === master.Report_ID);
    assert.equal(reopened.Duplicate_Count, 2);
    assert.ok(!(await request("/reports")).data.some((r) => r.Report_ID === master.Report_ID));
    const decisions = await Promise.all([review(master.Report_ID, "Rejected", reopened.Revision), review(master.Report_ID, "Verified", reopened.Revision)]);
    assert.deepEqual(decisions.map((r) => r.status).sort(), [200, 409]);
    // Whichever concurrent decision wins must affect every member exactly once.
    const winner = decisions.find((r) => r.status === 200).data;
    assert.equal(notifications.length, 5);
    const owned = (await request("/reports/mine", owner.token)).data;
    assert.equal(owned.find((r) => r.Report_ID === master.Report_ID).Status, winner.Status);
    if (winner.Status === "Verified") {
      await create(owner);
      const pending = (await queue()).find((r) => r.Report_ID === master.Report_ID);
      assert.equal((await review(master.Report_ID, "Rejected", pending.Revision)).status, 200);
    }
    assert.ok(!(await request("/reports", staff.token)).data.some((r) => r.Report_ID === master.Report_ID));
    assert.equal((await request("/reports/mine", other.token)).data.find((r) => r.Report_ID === duplicate.Report_ID).Status, "Rejected");
    assert.ok(notifications.some((r) => r.Report_ID === duplicate.Report_ID && r.Status === "Rejected"));
    await setupDatabase();
    assert.equal((await request("/reports/mine", owner.token)).data.find((r) => r.Report_ID === master.Report_ID).Status, "Rejected");

    // Editing a child detaches it from old evidence and matches its new position.
    const edited = await request(`/reports/${duplicate.Report_ID}`, other.token, { ...body, Latitude: body.Latitude + 1 }, "PUT");
    assert.equal(edited.status, 200);
    assert.equal(edited.data.Master_Report_ID, null);
    assert.equal(edited.data.Status, "Pending");
    assert.equal((await request(`/reports/${master.Report_ID}`, other.token, null, "DELETE")).status, 404);
    assert.equal((await request(`/reports/${master.Report_ID}`, owner.token, null, "DELETE")).status, 404);
    const retained = (await request("/reports/mine", owner.token)).data.find((r) => r.Report_ID === extra.Report_ID);
    assert.equal(retained.Master_Report_ID, master.Report_ID);
    assert.equal(retained.Status, "Rejected");

    // Simultaneous first reports at a new location have one original, with no lost duplicate.
    const concurrent = await Promise.all([create(owner, { Latitude: body.Latitude + 2 }), create(other, { Latitude: body.Latitude + 2 })]);
    const root = concurrent.find((r) => !r.Master_Report_ID);
    const child = concurrent.find((r) => r.Master_Report_ID);
    assert.equal(child.Master_Report_ID, root.Report_ID);
    const deleting = users.find((u) => u.user.User_ID === root.User_ID);
    const surviving = users.find((u) => u.user.User_ID === child.User_ID);
    assert.equal((await request(`/admin/users/${deleting.user.User_ID}`, admin.token, null, "DELETE")).status, 204);
    const survivor = (await request("/reports/mine", surviving.token)).data.find((r) => r.Report_ID === child.Report_ID);
    assert.equal(survivor.Master_Report_ID, null);
    assert.equal(survivor.Status, "Pending");
  } finally {
    for (const Email of emails) await pool.request().input("Email", sql.VarChar(254), Email).query(`
      UPDATE dbo.Reports SET Master_Report_ID = NULL WHERE Master_Report_ID IN
        (SELECT r.Report_ID FROM dbo.Reports r JOIN dbo.Users u ON r.User_ID = u.User_ID WHERE u.Email = @Email);
      DELETE FROM dbo.Reports WHERE User_ID IN (SELECT User_ID FROM dbo.Users WHERE Email = @Email);
      DELETE FROM dbo.Users WHERE Email = @Email;`);
    await new Promise((resolve) => server.close(resolve));
    await pool.close();
  }
});
