// Exercises the live SQL/API flow for account roles, seeded staff access and session permissions using temporary or mocked test fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const sql = require("mssql");
const bcrypt = require("bcryptjs");
const { getPool } = require("../../Connection");
const { setupDatabase } = require("../../Database/setup");
const { seedTestAccounts } = require("../fixtures/seed-test-accounts");
const { setAccountRole } = require("../../Database/account-role");
const app = require("../../server");
const { signupFixture } = require("../helpers/signup-fixture");

test("staff logins enforce account type, membership and permission levels; seeding preserves accounts", /* Check that staff logins enforce account type, membership and permission levels; seeding preserves accounts. */ async (t) => {
  const registerFixture = signupFixture(t);
  await setupDatabase();
  const pool = await getPool();
  const defaultAccounts = await pool.request().query(`
    SELECT u.Email, u.Role,
      CASE WHEN u.Role = 'admin' AND EXISTS
        (SELECT 1 FROM dbo.Admin a WHERE a.User_ID = u.User_ID) THEN 1
        WHEN u.Role = 'personnel' AND EXISTS
        (SELECT 1 FROM dbo.Personnel p WHERE p.User_ID = u.User_ID) THEN 1
        ELSE 0 END AS HasMembership
    FROM dbo.Users u
    WHERE u.Email IN ('admin@gmail.com', 'personal1@gmail.com', 'personal2@gmail.com')
    ORDER BY u.Email`);
  assert.deepEqual(defaultAccounts.recordset, [
    { Email: "admin@gmail.com", Role: "admin", HasMembership: 1 },
    { Email: "personal1@gmail.com", Role: "personnel", HasMembership: 1 },
    { Email: "personal2@gmail.com", Role: "personnel", HasMembership: 1 },
  ]);
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const accounts = ["admin", "personnel", "personnel", "citizen", "admin"].map((role) => ({
    name: "Login fixture", email: `roadsence-login-${randomUUID()}@example.com`, password: "fixture-password4545", role,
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
    await seedTestAccounts(pool, accounts.slice(0, 3));
    const citizen = accounts[3];
    const registered = await request("/register", {
      UserName: citizen.name, Email: citizen.email, Password: citizen.password,
      Role: "admin", Permission_Level: 2, AccountType: "admin",
    });
    assert.equal(registered.status, 201);
    assert.equal(registered.data.user.Permission_Level, 0);
    for (const account of accounts.slice(0, 4)) {
      const valid = await login(account);
      assert.equal(valid.status, 200, JSON.stringify(valid.data));
      const expected = { citizen: 0, personnel: 1, admin: 2 }[account.role];
      assert.equal(valid.data.user.Permission_Level, expected);
      assert.equal(valid.data.user.Role, account.role);
      assert.equal(valid.data.user.Password, undefined);
      assert.equal((await request("/profile", null, valid.data.token)).data.Permission_Level, expected);
      assert.equal((await request("/reports/pending", null, valid.data.token)).status, expected > 0 ? 200 : 403);
      assert.equal((await request("/admin/users", null, valid.data.token)).status, expected === 2 ? 200 : 403);
      for (const type of ["citizen", "personnel", "admin"].filter((type) => type !== account.role)) {
        assert.equal((await login(account, type)).status, 401);
      }
      assert.equal((await login(account, account.role, "wrong-password")).status, 401);
      assert.equal((await login(account, null)).status, expected === 0 ? 200 : 401);
    }
    for (const type of ["unknown", 2, {}, ["admin"]]) assert.equal((await login(accounts[0], type)).status, 400);
    assert.equal((await login(accounts[4])).status, 401, "Unknown accounts must be rejected");

    const hash = await bcrypt.hash("changed-password4545", 10);
    await pool.request().input("Email", sql.VarChar(254), accounts[0].email).input("Password", sql.VarChar(255), hash)
      .query("UPDATE dbo.Users SET Password = @Password, UserName = 'Preserved name' WHERE Email = @Email");
    await setupDatabase();
    await seedTestAccounts(pool, accounts.slice(0, 3));
    assert.equal((await login(accounts[0])).status, 401, "Rerunning seed must not reset a changed password");
    const preserved = await login(accounts[0], "admin", "changed-password4545");
    assert.equal(preserved.status, 200);
    assert.equal(preserved.data.user.UserName, "Preserved name");

    await assert.rejects(seedTestAccounts(pool, [accounts[4], { ...citizen, role: "admin" }]), /another role/);
    assert.equal((await login(accounts[4])).status, 401, "A collision must roll back the entire seed");
    assert.equal((await login(citizen)).data.user.Permission_Level, 0);

    const personnel = accounts[1];
    const staffSession = await login(personnel);
    await pool.request().input("Email", sql.VarChar(254), personnel.email)
      .query("DELETE p FROM dbo.Personnel p JOIN dbo.Users u ON u.User_ID = p.User_ID WHERE u.Email = @Email");
    assert.equal((await login(personnel)).status, 401, "A role alone must not bypass staff table membership");
    assert.equal((await request("/reports/pending", null, staffSession.data.token)).status, 403);
    await setAccountRole(pool, personnel.email, "admin");
    assert.equal((await login(personnel, "admin")).data.user.Permission_Level, 2);
    await setAccountRole(pool, personnel.email, "citizen");
    assert.equal((await request("/reports/pending", null, staffSession.data.token)).status, 403);
    assert.equal((await login(personnel, null)).data.user.Permission_Level, 0);
    const membership = await pool.request().input("Email", sql.VarChar(254), personnel.email).query(`
      SELECT (SELECT COUNT(*) FROM dbo.Admin a WHERE a.User_ID = u.User_ID) AS AdminCount,
        (SELECT COUNT(*) FROM dbo.Personnel p WHERE p.User_ID = u.User_ID) AS PersonnelCount
      FROM dbo.Users u WHERE Email = @Email`);
    assert.deepEqual(membership.recordset[0], { AdminCount: 0, PersonnelCount: 0 });
  } finally {
    for (const account of accounts) {
      await pool.request().input("Email", sql.VarChar(254), account.email).query("DELETE FROM dbo.Users WHERE Email = @Email");
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.close();
  }
});
