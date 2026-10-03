// Exercises the live SQL/API flow for submission limits, reporting blocks and role-based visibility using temporary or mocked test fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const sql = require("mssql");
const { getPool } = require("../../Connection");
const { setupDatabase } = require("../../Database/setup");
const { setAccountRole } = require("../../Database/account-role");
const app = require("../../server");
const { signupFixture } = require("../helpers/signup-fixture");

test("latest Dikshya visibility and report-based, concurrent submission limits", /* Check that latest Dikshya visibility and report-based, concurrent submission limits. */ async (t) => {
  const registerFixture = signupFixture(t);
  process.env.MAIL_USER = "";
  process.env.MAIL_PASS = "";
  await setupDatabase();
  const pool = await getPool();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const emails = Array.from({ length: 3 }, () => `roadsence-protection-${randomUUID()}@example.com`);
  // Send a fixture API request and return its response details for assertions.
  async function request(route, token, body, method = body ? "POST" : "GET") {
    const response = route === "/register" ? await registerFixture(base, body) : await fetch(base + route, {
      method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, retry: response.headers.get("retry-after"), data: response.status === 204 ? null : await response.json() };
  }
  const body = { Latitude: -47.678912, Longitude: -112.678912, Description: "Protection fixture", Condition_Type: "Pothole", Severity: "High" };
  try {
    const users = [];
    for (const Email of emails) {
      const result = await request("/register", null, { UserName: "Protection fixture", Email, Password: "test-password123" });
      assert.equal(result.status, 201);
      users.push(result.data);
    }
    const [owner, other, staff] = users;
    await setAccountRole(pool, staff.user.Email, "personnel");
    assert.equal((await request("/reports/block-status")).status, 401);
    assert.equal((await request("/reports", null, body)).status, 401);
    assert.equal((await request("/reports/mine")).status, 401);
    assert.equal((await request("/reports/pending")).status, 401);
    assert.equal((await request("/reports", "invalid-token")).status, 401);
    assert.equal((await request("/reports/block-status", owner.token)).data.blocked, false);
    assert.equal((await request("/reports", owner.token, { ...body, Latitude: 91 })).status, 400);

    const submissions = await Promise.all(Array.from({ length: 8 }, () => request("/reports", owner.token, body)));
    assert.equal(submissions.filter((r) => r.status === 201).length, 5, "New accounts accept exactly five simultaneous submissions");
    const refused = submissions.filter((r) => r.status === 429);
    assert.equal(refused.length, 3);
    assert.ok(refused.every((r) => Number(r.retry) > 7100 && r.data.seconds_left > 7100));
    const first = submissions.find((r) => r.status === 201).data;
    // Read the owner's stored reporting deadline to check that retries do not extend it.
    const blockedUntil = async () => (await pool.request().input("id", sql.Int, owner.user.User_ID)
      .query("SELECT Report_Blocked_Until FROM dbo.Users WHERE User_ID = @id")).recordset[0].Report_Blocked_Until.toISOString();
    const before = await blockedUntil();
    assert.equal((await request("/reports", owner.token, body)).status, 429);
    assert.equal(await blockedUntil(), before, "Retrying never extends an active block");
    const group = (await request("/reports/pending", staff.token)).data.find((r) => r.Report_ID === first.Report_ID);
    assert.equal((await request(`/reports/${first.Report_ID}/status`, staff.token, { Status: "Rejected", Revision: group.Revision }, "PATCH")).status, 200);
    const second = submissions.filter((r) => r.status === 201)[1].data;
    assert.equal((await request(`/reports/${second.Report_ID}`, owner.token, undefined, "DELETE")).status, 404);
    assert.equal((await request("/reports", owner.token, body)).status, 429);
    const count = (await pool.request().input("id", sql.Int, owner.user.User_ID)
      .query("SELECT COUNT(*) AS N FROM dbo.Reports WHERE User_ID = @id")).recordset[0].N;
    assert.equal(count, 5, "Rejected and grouped reports still count; citizen deletion is unavailable");
    const counted = await request("/reports/block-status", owner.token);
    assert.equal(counted.data.blocked, true);
    await setupDatabase();
    assert.equal(await blockedUntil(), before, "Setup reruns preserve blocks");

    // Exercise each established-account window and the longest simultaneous block.
    // Replace a fixture account's submission history to exercise a chosen rate-limit window.
    async function seedHistory(number, minutesAgo) {
      await pool.request().input("id", sql.Int, other.user.User_ID).input("n", sql.Int, number)
        .input("age", sql.Int, minutesAgo).query(`
          UPDATE dbo.Reports SET Master_Report_ID = NULL
            WHERE Master_Report_ID IN (SELECT Report_ID FROM dbo.Reports WHERE User_ID = @id);
          DELETE FROM dbo.Reports WHERE User_ID = @id;
          UPDATE dbo.Users SET Created_At = DATEADD(DAY, -2, SYSUTCDATETIME()), Report_Blocked_Until = NULL WHERE User_ID = @id;
          DECLARE @i INT = 0;
          WHILE @i < @n BEGIN
            INSERT INTO dbo.Reports(User_ID, Latitude, Longitude, Description, Severity, Condition_Type, Created_At)
            VALUES (@id, 0, 0, 'Limit fixture', 'Low', 'Other', DATEADD(MINUTE, -@age, SYSDATETIMEOFFSET()));
            SET @i += 1;
          END;`);
    }
    for (const [count, minutes, hours, isNew] of [[9, 0, 2], [19, 10, 2], [49, 120, 6], [9, 10, 2, true], [19, 120, 6, true]]) {
      await seedHistory(count, minutes);
      if (isNew) await pool.request().input("id", sql.Int, other.user.User_ID)
        .query("UPDATE dbo.Users SET Created_At = SYSUTCDATETIME() WHERE User_ID = @id");
      assert.equal((await request("/reports", other.token, body)).status, 201);
      const blocked = (await pool.request().input("id", sql.Int, other.user.User_ID)
        .query("SELECT DATEDIFF(SECOND, SYSUTCDATETIME(), Report_Blocked_Until) AS Seconds FROM dbo.Users WHERE User_ID = @id")).recordset[0].Seconds;
      assert.ok(blocked >= hours * 3600 - 5 && blocked <= hours * 3600);
      assert.equal((await request("/reports", other.token, body)).status, 429);
    }
    await seedHistory(49, 120);
    await pool.request().input("id", sql.Int, other.user.User_ID).query(`
      UPDATE TOP (9) dbo.Reports SET Created_At = SYSUTCDATETIME() WHERE User_ID = @id;`);
    assert.equal((await request("/reports", other.token, body)).status, 201);
    const longest = (await pool.request().input("id", sql.Int, other.user.User_ID)
      .query("SELECT DATEDIFF(SECOND, SYSUTCDATETIME(), Report_Blocked_Until) AS Seconds FROM dbo.Users WHERE User_ID = @id")).recordset[0].Seconds;
    assert.ok(longest >= 6 * 3600 - 5, "Simultaneous burst and daily thresholds use the longest block");
    await seedHistory(50, 120);
    await pool.request().input("id", sql.Int, other.user.User_ID)
      .query("UPDATE dbo.Users SET Report_Blocked_Until = DATEADD(HOUR, -1, SYSUTCDATETIME()) WHERE User_ID = @id");
    const windowFull = await request("/reports", other.token, body);
    assert.equal(windowFull.status, 429);
    assert.ok(windowFull.data.seconds_left > 21 * 3600);
    assert.ok((await request("/reports/block-status", other.token)).data.seconds_left > 21 * 3600);
    await pool.request().input("id", sql.Int, other.user.User_ID)
      .query("UPDATE dbo.Reports SET Created_At = DATEADD(HOUR, -25, SYSUTCDATETIME()) WHERE User_ID = @id");
    assert.equal((await request("/reports/block-status", other.token)).data.blocked, false);
    assert.equal((await request("/reports", other.token, body)).status, 201);

    // Isolate visibility fixtures.
    for (const user of users) await pool.request().input("id", sql.Int, user.user.User_ID).query("UPDATE dbo.Reports SET Master_Report_ID = NULL WHERE Master_Report_ID IN (SELECT Report_ID FROM dbo.Reports WHERE User_ID = @id); DELETE FROM dbo.Reports WHERE User_ID = @id");
    // Create controlled fixture data for the scenarios in this test.
    async function fixture(Status, age, user = owner, condition = "Pothole") {
      return (await pool.request().input("id", sql.Int, user.user.User_ID).input("status", sql.VarChar(10), Status)
        .input("age", sql.Int, age).input("condition", sql.NVarChar(50), condition).query(`
          INSERT INTO dbo.Reports(User_ID, Latitude, Longitude, Description, Severity, Condition_Type, Status, Created_At)
          OUTPUT INSERTED.Report_ID VALUES (@id, -47.678912, -112.678912, 'Visibility fixture', 'Low', @condition, @status,
            DATEADD(HOUR, -@age, SYSUTCDATETIME()))`)).recordset[0].Report_ID;
    }
    const recent = await fixture("Pending", 1);
    const old = await fixture("Pending", 73);
    const unknown = await fixture("Pending", null);
    const verified = await fixture("Verified", 80);
    const rejected = await fixture("Rejected", 1);
    await fixture("Pending", 1, other);
    await fixture("Pending", 1, other, "Flooding");
    // Fetch map reports for the supplied test session.
    const rows = async (token) => (await request("/reports", token)).data;
    const guests = await rows();
    assert.ok(guests.some((r) => r.Report_ID === verified));
    assert.ok(!guests.some((r) => r.Report_ID === recent), "Guests only see verified reports");
    assert.ok(guests.every((r) => !r.Is_Mine));
    assert.ok(!guests.some((r) => [old, unknown, rejected].includes(r.Report_ID)));
    const community = await rows(other.token);
    assert.equal(community.find((r) => r.Report_ID === recent).Reporter_Count, 1, "Unlinked historical reports count only their own reporter");
    assert.ok(!community.some((r) => [old, unknown, rejected].includes(r.Report_ID)));
    const ownerMap = await rows(owner.token);
    assert.ok(!ownerMap.some((r) => [old, unknown].includes(r.Report_ID)), "Expired reports are staff-only, including for their owner");
    for (const token of [staff.token]) {
      const reports = await rows(token);
      for (const id of [recent, old, unknown, verified]) assert.ok(reports.some((r) => r.Report_ID === id));
      assert.ok(!reports.some((r) => r.Report_ID === rejected));
    }
    const mine = (await request("/reports/mine", owner.token)).data;
    assert.equal(mine.length, 3);
    assert.ok(mine.every((r) => r.User_ID === owner.user.User_ID));
    await setAccountRole(pool, staff.user.Email, "citizen");
    assert.ok(!(await rows(staff.token)).some((r) => r.Report_ID === old), "Staff visibility is revoked immediately");
  } finally {
    for (const Email of emails) await pool.request().input("Email", sql.VarChar(254), Email).query(`
      UPDATE dbo.Reports SET Master_Report_ID = NULL WHERE Master_Report_ID IN (SELECT r.Report_ID FROM dbo.Reports r JOIN dbo.Users u ON r.User_ID = u.User_ID WHERE u.Email = @Email);
      DELETE FROM dbo.Reports WHERE User_ID IN (SELECT User_ID FROM dbo.Users WHERE Email = @Email);
      DELETE FROM dbo.Users WHERE Email = @Email;`);
    await new Promise((resolve) => server.close(resolve));
    await pool.close();
  }
});
