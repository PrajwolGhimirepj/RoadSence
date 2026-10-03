// Exercises the live SQL/API flow for personnel/admin tools, review permissions and account deletion using temporary or mocked test fixtures.
// Live SQL integration: touches only uniquely named fixture accounts/reports.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const sql = require("mssql");
const { getPool } = require("../../Connection");
const { setupDatabase } = require("../../Database/setup");
const { setAccountRole } = require("../../Database/account-role");
const app = require("../../server");
const { signupFixture } = require("../helpers/signup-fixture");

test("additive migration, permissions, nearby detection, review conflicts and safe account deletion", /* Check that additive migration, permissions, nearby detection, review conflicts and safe account deletion. */ async (t) => {
  const registerFixture = signupFixture(t);
  // Never send email to fixture addresses, even when the local app has mail configured.
  process.env.MAIL_USER = "";
  process.env.MAIL_PASS = "";
  await setupDatabase();
  const pool = await getPool();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const emails = Array.from(
    { length: 4 },
    () => `roadsence-staff-${randomUUID()}@example.com`,
  );
  // Send a fixture API request and return its response details for assertions.
  async function request(route, { method = "GET", token, body } = {}) {
    const response = route === "/register" ? await registerFixture(base, body) : await fetch(`${base}${route}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return {
      status: response.status,
      data: response.status === 204 ? null : await response.json(),
    };
  }
  // Change a fixture account's database role for permission checks.
  async function role(user, Role) {
    await setAccountRole(pool, user.user.Email, Role);
  }
  try {
    const users = [];
    for (const Email of emails) {
      const result = await request("/register", {
        method: "POST",
        body: {
          UserName: "Staff test",
          Email,
          Password: "test-password123",
          Role: "admin",
        },
      });
      assert.equal(result.status, 201, JSON.stringify(result.data));
      assert.equal(
        result.data.user.Role,
        "citizen",
        "Registration must ignore supplied roles",
      );
      users.push(result.data);
    }
    const [owner, staff, admin, other] = users;
    await role(staff, "personnel");
    await role(admin, "admin");
    assert.equal(
      (await request("/profile", { token: staff.token })).data.Role,
      "personnel",
    );
    const profile = await request("/profile", {
      method: "PUT",
      token: owner.token,
      body: {
        UserName: "Still citizen",
        Email: emails[0],
        Role: "admin",
      },
    });
    assert.equal(profile.data.Role, "citizen");
    for (const path of ["/reports/pending", "/admin/users"]) {
      assert.equal((await request(path)).status, 401);
      assert.equal((await request(path, { token: owner.token })).status, 403);
    }
    assert.equal(
      (await request("/admin/users", { token: staff.token })).status,
      403,
    );
    assert.equal(
      (await request("/reports/pending", { token: admin.token })).status,
      200,
    );
    const body = {
      Latitude: -42.123456,
      Longitude: -120.123456,
      Condition_Type: "Pothole",
      Severity: "High",
      Description: "Staff integration fixture",
      Image_Link: "https://example.com/fixture.png",
    };
    const reports = [];
    for (const user of [staff, admin]) {
      assert.equal((await request("/reports", {
        method: "POST", token: user.token, body,
      })).status, 403, "Staff cannot submit reports, including with a token issued as a citizen");
    }
    for (const [user, extra] of [
      [owner, {}],
      [other, { Latitude: body.Latitude + 0.0001 }],
      [other, { Condition_Type: "Flooding" }],
      [other, { Latitude: body.Latitude + 0.01 }],
    ]) {
      const result = await request("/reports", {
        method: "POST",
        token: user.token,
        body: { ...body, ...extra, Status: "Verified" },
      });
      assert.equal(result.status, 201);
      assert.equal(result.data.Status, "Pending");
      assert.ok(result.data.Created_At);
      reports.push(result.data);
    }
    const report = reports[0];
    for (const Role of ["personnel", "admin"]) {
      await role(owner, Role);
      assert.equal((await request(`/reports/${report.Report_ID}`, {
        method: "PUT", token: owner.token, body,
      })).status, 403, "Promoted staff cannot resubmit their existing reports");
    }
    await role(owner, "citizen");
    const queue = await request("/reports/pending", { token: staff.token });
    assert.equal(queue.status, 200, JSON.stringify(queue.data));
    assert.equal(
      queue.data.find((r) => r.Report_ID === report.Report_ID).Duplicate_Count,
      1,
    );
    assert.ok(
      (await request("/reports", { token: owner.token })).data.some(
        (r) => r.Report_ID === report.Report_ID,
      ),
      "Pending reports must be immediately visible to their owner",
    );
    const path = `/reports/${report.Report_ID}/status`;
    assert.equal(
      (
        await request(path, {
          method: "PATCH",
          token: owner.token,
          body: { Status: "Verified", Revision: 0 },
        })
      ).status,
      403,
    );
    for (const body of [
      { Status: "Unknown", Revision: 0 },
      { Status: "Verified" },
      { Status: "Verified", Revision: -1 },
    ]) {
      assert.equal(
        (await request(path, { method: "PATCH", token: staff.token, body }))
          .status,
        400,
      );
    }
    assert.equal(
      (
        await request("/reports/1oops/status", {
          method: "PATCH",
          token: staff.token,
          body: { Status: "Verified", Revision: 0 },
        })
      ).status,
      400,
    );
    const reviewed = await request(path, {
      method: "PATCH",
      token: staff.token,
      body: { Status: "Verified", Revision: queue.data.find((r) => r.Report_ID === report.Report_ID).Revision },
    });
    assert.equal(reviewed.status, 200, JSON.stringify(reviewed.data));
    assert.equal(reviewed.data.Status, "Verified");
    assert.ok(reviewed.data.Reviewed_At);
    const storedTimes = (await pool.request().input("id", sql.Int, report.Report_ID).query(`
      SELECT DATEPART(TZOFFSET, Created_At) AS Created_Offset,
        DATEPART(TZOFFSET, Reviewed_At) AS Reviewed_Offset
      FROM dbo.Reports WHERE Report_ID = @id`)).recordset[0];
    assert.equal(storedTimes.Created_Offset, 345);
    assert.equal(storedTimes.Reviewed_Offset, 345);
    assert.equal(reviewed.data.Image_Link, body.Image_Link);
    assert.equal(
      (
        await request(path, {
          method: "PATCH",
          token: staff.token,
          body: { Status: "Rejected", Revision: 0 },
        })
      ).status,
      409,
    );
    const edited = await request(`/reports/${report.Report_ID}`, {
      method: "PUT",
      token: owner.token,
      body: { ...body, Description: "Owner changed evidence", Latitude: body.Latitude + 1 },
    });
    assert.equal(edited.status, 200);
    assert.equal(edited.data.Status, "Pending");
    assert.equal(edited.data.Reviewed_At, null);
    assert.equal(
      (
        await request(path, {
          method: "PATCH",
          token: staff.token,
          body: { Status: "Verified", Revision: 0 },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await request(path, {
          method: "PATCH",
          token: staff.token,
          body: { Status: "Rejected", Revision: edited.data.Revision },
        })
      ).status,
      200,
    );
    const publicRows = (await request("/reports")).data;
    assert.ok(
      !publicRows.some((r) => r.Report_ID === report.Report_ID),
      "Rejected reports must be deleted from public listings",
    );
    await setupDatabase();
    const persisted = (
      await request("/reports/mine", { token: owner.token })
    ).data.find((r) => r.Report_ID === report.Report_ID);
    assert.equal(
      persisted.Status,
      "Rejected",
      "Rejected reports remain in the reporter history",
    );
    // Revoking a role must invalidate staff access even with the same token.
    await role(staff, "citizen");
    assert.equal(
      (await request("/reports/pending", { token: staff.token })).status,
      403,
    );
    await role(staff, "personnel");
    const accounts = await request("/admin/users", { token: admin.token });
    assert.equal(accounts.status, 200);
    assert.equal(
      accounts.data.find((u) => u.User_ID === owner.user.User_ID).Report_Count,
      1,
    );
    assert.ok(accounts.data.every((u) => u.Password === undefined));
    assert.equal(
      (
        await request(`/admin/users/${admin.user.User_ID}`, {
          method: "DELETE",
          token: admin.token,
        })
      ).status,
      400,
    );
    await role(other, "admin");
    assert.equal(
      (
        await request(`/admin/users/${other.user.User_ID}`, {
          method: "DELETE",
          token: admin.token,
        })
      ).status,
      403,
    );
    await role(other, "citizen");
    assert.equal(
      (
        await request(`/admin/users/${owner.user.User_ID}`, {
          method: "DELETE",
          token: staff.token,
        })
      ).status,
      403,
    );
    // Deleting a reviewer must preserve others' reviewed reports.
    assert.equal(
      (
        await request(`/admin/users/${staff.user.User_ID}`, {
          method: "DELETE",
          token: admin.token,
        })
      ).status,
      204,
    );
    assert.equal(
      (await request("/reports/pending", { token: staff.token })).status,
      401,
    );
    assert.equal(
      (await request("/reports/mine", { token: owner.token })).data.length,
      1,
    );
    assert.equal(
      (
        await request(`/admin/users/${owner.user.User_ID}`, {
          method: "DELETE",
          token: admin.token,
        })
      ).status,
      204,
    );
    assert.equal(
      (
        await request(`/admin/users/${owner.user.User_ID}`, {
          method: "DELETE",
          token: admin.token,
        })
      ).status,
      404,
    );
    assert.ok(
      !(await request("/reports")).data.some(
        (r) => r.Report_ID === report.Report_ID,
      ),
    );
    assert.equal(
      (await request("/reports/mine", { token: other.token })).data.length,
      3,
    );
  } finally {
    for (const Email of emails) {
      await pool.request().input("Email", sql.VarChar(254), Email).query(`
        DELETE FROM dbo.Reports WHERE User_ID IN (SELECT User_ID FROM dbo.Users WHERE Email = @Email);
        DELETE FROM dbo.Users WHERE Email = @Email;`);
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.close();
  }
});
