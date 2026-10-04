// Exercises the live SQL/API flow for account roles, seeded staff access and session permissions using temporary or mocked test fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const sql = require("mssql");
const bcrypt = require("bcryptjs");
const { getPool } = require("../../Connection");
const { setupDatabase } = require("../../Database/setup");
const { seedDefaultAccounts } = require("../../Database/default-accounts");
const { ALL_ACCOUNTS } = require("../../Authentication/accounts");
const { purgeFixture } = require("../helpers/accounts");
const app = require("../../server");
const { signupFixture } = require("../helpers/signup-fixture");

test("staff logins enforce account type and current roles; seeding preserves accounts", /* Check that staff logins enforce account type and current roles; seeding preserves accounts. */ async (t) => {
  const registerFixture = signupFixture(t);
  await setupDatabase();
  const pool = await getPool();
  const defaultAccounts = await pool.request().query(`
    SELECT u.Email, u.Role
    FROM (${ALL_ACCOUNTS}) u
    WHERE u.Email IN ('admin@gmail.com', 'personal1@gmail.com', 'personal2@gmail.com')
    ORDER BY u.Email`);
  assert.deepEqual(defaultAccounts.recordset, [
    { Email: "admin@gmail.com", Role: "admin" },
    { Email: "personal1@gmail.com", Role: "personnel" },
    { Email: "personal2@gmail.com", Role: "personnel" },
  ]);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const accounts = ["admin", "personnel", "personnel", "citizen", "admin"].map((role) => ({
    name: "Login fixture", email: `roadsense-login-${randomUUID()}@example.com`, password: "fixture-password4545", role,
  }));
  // Send a fixture API request and return its response details for assertions.
  async function request(path, body, token) {
    const response = path === "/register" ? await registerFixture(base, body) : await fetch(`${base}${path}`, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return { status: response.status, data: await response.json() };
  }
  // Submit login credentials and the selected account type.
  const login = (account, AccountType = account.role, Password = account.password) => request("/login", {
    Email: account.email.toUpperCase(), Password, ...(AccountType === null ? {} : { AccountType }),
  });
  try {
    await seedDefaultAccounts(pool, accounts.slice(0, 3));
    const citizen = accounts[3];
    const registered = await request("/register", {
      UserName: citizen.name, Email: citizen.email, Password: citizen.password,
      Role: "admin", Permission_Level: 2, AccountType: "admin",
    });
    assert.equal(registered.status, 201);
    assert.equal(registered.data.user.Role, "citizen");
    assert.equal(registered.data.user.Permission_Level, undefined);
    for (const account of accounts.slice(0, 4)) {
      const valid = await login(account);
      assert.equal(valid.status, 200, JSON.stringify(valid.data));
      const staff = account.role !== "citizen";
      assert.equal(valid.data.user.Permission_Level, undefined);
      assert.equal(valid.data.user.Role, account.role);
      assert.equal(valid.data.user.Password, undefined);
      assert.equal((await request("/profile", null, valid.data.token)).data.Role, account.role);
      assert.equal((await request("/reports/pending", null, valid.data.token)).status, staff ? 200 : 403);
      assert.equal((await request("/admin/users", null, valid.data.token)).status, account.role === "admin" ? 200 : 403);
      for (const type of ["citizen", "personnel", "admin"].filter((type) => type !== account.role)) {
        assert.equal((await login(account, type)).status, 401);
      }
      assert.equal((await login(account, account.role, "wrong-password")).status, 401);
      assert.equal((await login(account, null)).status, !staff ? 200 : 401);
    }
    for (const type of ["unknown", 2, {}, ["admin"]]) assert.equal((await login(accounts[0], type)).status, 400);
    assert.equal((await login(accounts[4])).status, 401, "Unknown accounts must be rejected");

    const hash = await bcrypt.hash("changed-password4545", 10);
    await pool.request().input("Email", sql.VarChar(254), accounts[0].email).input("Password", sql.VarChar(255), hash)
      .query("UPDATE dbo.Admin SET Password_Hash = @Password, Name = 'Preserved name' WHERE Email = @Email");
    await setupDatabase();
    await seedDefaultAccounts(pool, accounts.slice(0, 3));
    assert.equal((await login(accounts[0])).status, 401, "Rerunning seed must not reset a changed password");
    const preserved = await login(accounts[0], "admin", "changed-password4545");
    assert.equal(preserved.status, 200);
    assert.equal(preserved.data.user.UserName, "Preserved name");

    await assert.rejects(seedDefaultAccounts(pool, [accounts[4], { ...citizen, role: "admin" }]), /another role/);
    assert.equal((await login(accounts[4])).status, 401, "A collision must roll back the entire seed");
    assert.equal((await login(citizen)).data.user.Role, "citizen");

    const personnel = accounts[1];
    const staffSession = await login(personnel);
    await pool.request().input("Email", sql.VarChar(254), personnel.email)
      .query("DELETE FROM dbo.Personnel WHERE Email = @Email");
    assert.equal((await request("/reports/pending", null, staffSession.data.token)).status, 401);
    assert.equal((await request("/admin/users", null, staffSession.data.token)).status, 401);
    assert.equal((await login(personnel)).status, 401);
    const schema = await pool.request().query(`SELECT name FROM sys.tables WHERE schema_id = SCHEMA_ID('dbo') ORDER BY name;
      SELECT name FROM sys.columns WHERE (object_id = OBJECT_ID('dbo.Users') AND name = 'Permission_Level')
        OR (object_id IN (OBJECT_ID('dbo.Admin'), OBJECT_ID('dbo.Personnel')) AND name = 'Deleted_At')
        OR (object_id = OBJECT_ID('dbo.Report_Actions') AND name IN ('Actor_Admin_ID', 'Notes', 'Previous_Status', 'New_Status'))`);
    assert.deepEqual(schema.recordsets[0].map((row) => row.name), ["Admin", "Personnel", "Report_Actions", "Report_Conditions", "Reports", "Signup_Challenges", "Users"]);
    assert.equal(schema.recordsets[1].length, 0);
  } finally {
    for (const account of accounts) {
      await purgeFixture(pool, account.email);
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.close();
  }
});
