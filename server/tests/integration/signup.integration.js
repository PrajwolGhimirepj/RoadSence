// Exercises the live SQL/API flow for OTP signup, resend limits, expiry and account creation using temporary or mocked test fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const sql = require("mssql");
const { getPool } = require("../../Connection");
const { setupDatabase } = require("../../Database/setup");
const mailer = require("../../Mail/mailer");
const app = require("../../server");

test("signup requires a delivered, unexpired, single-use email code with durable limits", /* Check that signup requires a delivered, unexpired, single-use email code with durable limits. */ async (t) => {
  await setupDatabase();
  const pool = await getPool();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const emails = Array.from(
    { length: 7 },
    () => `otp-${randomUUID()}@example.com`,
  );
  const codes = new Map();
  const send = t.mock.method(mailer, "sendSignupOtp", async (email, code) => {
    codes.set(email, code);
  });
  t.mock.method(console, "error", () => {});
  // Build valid account details for a test with optional field overrides.
  const details = (index = 0) => ({
    UserName: "OTP fixture",
    Email: emails[index],
    Password: " exact password ",
    Role: "admin",
  });
  // Send a fixture API request and return its response details for assertions.
  async function request(route, body) {
    const response = await fetch(base + route, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return {
      status: response.status,
      data: await response.json(),
      retry: response.headers.get("retry-after"),
    };
  }
  // Count matching SQL accounts to verify signup does not create duplicates.
  async function countUsers() {
    return (
      await pool
        .request()
        .input("Email", sql.VarChar(254), emails[0])
        .query("SELECT COUNT(*) AS N FROM dbo.Users WHERE Email = @Email")
    ).recordset[0].N;
  }
  // Adjust a fixture challenge timestamp to exercise expiry and resend limits.
  async function ageChallenge(id, minutes = 2) {
    await pool
      .request()
      .input("ID", sql.UniqueIdentifier, id)
      .input("Age", sql.Int, minutes)
      .query(
        "UPDATE dbo.Signup_Challenges SET Created_At = DATEADD(MINUTE, -@Age, SYSUTCDATETIME()) WHERE Challenge_ID = @ID",
      );
  }
  try {
    assert.equal((await request("/register", details())).status, 400);
    assert.equal(await countUsers(), 0);
    assert.equal(
      (await request("/register/otp", { ...details(), Email: "invalid" }))
        .status,
      400,
    );
    let start = await request("/register/otp", {
      ...details(),
      Email: ` ${emails[0].toUpperCase()} `,
    });
    assert.equal(start.status, 202, JSON.stringify(start.data));
    assert.equal(
      await countUsers(),
      0,
      "Sending a code must not create a user",
    );
    assert.equal(start.data.OTP, undefined);
    assert.match(codes.get(emails[0]), /^\d{6}$/);
    let body = {
      ...details(),
      Challenge_ID: start.data.challenge_id,
      OTP: codes.get(emails[0]),
    };
    const stored = (
      await pool
        .request()
        .input("ID", sql.UniqueIdentifier, body.Challenge_ID)
        .query(
          "SELECT Code_Hash FROM dbo.Signup_Challenges WHERE Challenge_ID = @ID",
        )
    ).recordset[0];
    assert.match(stored.Code_Hash, /^[a-f0-9]{64}$/);
    assert.notEqual(stored.Code_Hash, body.OTP);
    const cooldown = await request("/register/otp", details());
    assert.equal(cooldown.status, 429);
    assert.ok(Number(cooldown.retry) > 0);
    assert.equal(
      (await request("/register", { ...body, Email: emails[1] })).status,
      400,
    );
    assert.equal(
      (await request("/register", { ...body, OTP: "invalid" })).status,
      400,
    );
    const wrong = body.OTP === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++)
      assert.equal(
        (await request("/register", { ...body, OTP: wrong })).status,
        400,
      );
    assert.equal(
      (await request("/register", body)).status,
      400,
      "Correct code cannot bypass exhausted attempts",
    );
    assert.equal(await countUsers(), 0);

    await ageChallenge(body.Challenge_ID);
    start = await request("/register/otp", details());
    assert.equal(start.status, 202);
    assert.equal(
      (await request("/register", body)).status,
      400,
      "Resend invalidates the old challenge",
    );
    body = {
      ...details(),
      Challenge_ID: start.data.challenge_id,
      OTP: codes.get(emails[0]),
    };
    await pool
      .request()
      .input("ID", sql.UniqueIdentifier, body.Challenge_ID)
      .query(
        "UPDATE dbo.Signup_Challenges SET Expires_At = DATEADD(SECOND, -1, SYSUTCDATETIME()) WHERE Challenge_ID = @ID",
      );
    assert.equal((await request("/register", body)).status, 400);
    await ageChallenge(body.Challenge_ID);
    start = await request("/register/otp", details());
    body = {
      ...details(),
      Challenge_ID: start.data.challenge_id,
      OTP: codes.get(emails[0]),
    };
    await setupDatabase();
    const concurrent = await Promise.all([
      request("/register", body),
      request("/register", body),
    ]);
    assert.deepEqual(concurrent.map((r) => r.status).sort(), [201, 400]);
    assert.equal(await countUsers(), 1);
    const account = concurrent.find((r) => r.status === 201).data;
    assert.equal(account.user.Role, "citizen");
    assert.equal(account.user.Password, undefined);
    assert.ok(account.token);
    assert.equal((await request("/register", body)).status, 400);
    assert.equal((await request("/register/otp", details())).status, 409);
    assert.equal(
      (
        await request("/login", {
          Email: emails[0],
          Password: " exact password ",
        })
      ).status,
      200,
    );

    send.mock.mockImplementation(async () => {
      throw Object.assign(new Error("secret SMTP details"), { code: "EAUTH" });
    });
    const failed = await request("/register/otp", details(1));
    assert.equal(failed.status, 503);
    assert.equal(failed.retry, "60");
    assert.equal(failed.data.challenge_id, undefined);
    assert.doesNotMatch(JSON.stringify(failed.data), /secret SMTP/);
    const inactive = (
      await pool
        .request()
        .input("Email", sql.VarChar(254), emails[1])
        .query("SELECT Active FROM dbo.Signup_Challenges WHERE Email = @Email")
    ).recordset[0];
    assert.equal(inactive.Active, false);
    send.mock.mockImplementation(async (email, code) => {
      codes.set(email, code);
    });

    const simultaneous = await Promise.all([
      request("/register/otp", details(2)),
      request("/register/otp", details(2)),
    ]);
    assert.deepEqual(simultaneous.map((r) => r.status).sort(), [202, 429]);
    for (let i = 0; i < 5; i++) {
      const sent = await request("/register/otp", details(3));
      assert.equal(sent.status, 202);
      await ageChallenge(sent.data.challenge_id);
    }
    assert.equal(
      (await request("/register/otp", details(3))).status,
      429,
      "Email hourly limit survives resends",
    );
    // Seed only this fixture's IP-limit rows; no real users or unrelated limits are modified.
    await pool.request().input("Email", sql.VarChar(254), emails[4]).query(`
      DECLARE @i INT = 0;
      WHILE @i < 20 BEGIN
        INSERT INTO dbo.Signup_Challenges(Challenge_ID, Email, Request_IP, Expires_At)
        VALUES(NEWID(), @Email, '127.0.0.1', SYSUTCDATETIME());
        SET @i += 1;
      END;`);
    assert.equal(
      (await request("/register/otp", details(5))).status,
      429,
      "IP limit covers different email addresses",
    );
  } finally {
    for (const Email of emails) {
      await pool.request().input("Email", sql.VarChar(254), Email).query(`
        DELETE FROM dbo.Signup_Challenges WHERE Email = @Email;
        DELETE FROM dbo.Users WHERE Email = @Email;`);
    }
    await new Promise((resolve) => server.close(resolve));
    await pool.close();
  }
});
