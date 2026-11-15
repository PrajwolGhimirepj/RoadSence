// Checks JSON account persistence, OTP signup and storage fallback rules with Node assertions and controlled fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const jwt = require("jsonwebtoken");

test("JSON accounts require OTP, persist exact passwords, isolate sessions and reject staff escalation", /* Check that JSON accounts require OTP, persist exact passwords, isolate sessions and reject staff escalation. */ async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "roadsense-accounts-"));
  const previous = { ...process.env };
  process.env.AUTH_STORE = "json";
  process.env.USER_STORE_FILE = path.join(directory, "accounts.json");
  process.env.JWT_SECRET = "fallback-test-only-secret";
  const mailer = require("../../Mail/mailer");
  const codes = new Map();
  const sentEmails = [];
  t.mock.method(mailer, "sendSignupOtp", async (email, code) => {
    sentEmails.push(email);
    codes.set(email, code);
  });
  const app = require("../../server");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  // Send a fixture API request and return its response details for assertions.
  async function request(route, body, token, method = body ? "POST" : "GET") {
    const response = await fetch(base + route, { method, headers: {
      "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}),
    }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, data: await response.json() };
  }
  // Build valid account details for a test with optional field overrides.
  const details = (n) => ({ UserName: `Local ${n}`, Email: `local${n}@gmail.com`, Password: " exact password ", Role: "admin" });
  try {
    assert.equal((await request("/register", details(1))).status, 400);
    const challenge = await request("/register/otp", details(1));
    assert.equal(challenge.status, 202);
    assert.equal((await request("/register/otp", details(1))).status, 429);
    const body = { ...details(1), Challenge_ID: challenge.data.challenge_id, OTP: codes.get(details(1).Email) };
    const badCode = body.OTP === "000000" ? "111111" : "000000";
    assert.equal((await request("/register", { ...body, OTP: badCode })).status, 400);
    const registered = await request("/register", body);
    assert.equal(registered.status, 201, JSON.stringify(registered.data));
    const { token, user } = registered.data;
    assert.equal(user.Role, "citizen");
    assert.equal(user.Permission_Level, undefined);
    assert.equal(user.Account_Store, "json");
    assert.equal(user.Password, undefined);
    const stored = JSON.parse(await fs.readFile(process.env.USER_STORE_FILE, "utf8"));
    stored.users[0].Email = details(1).Email.toUpperCase();
    await fs.writeFile(process.env.USER_STORE_FILE, JSON.stringify(stored));
    const sendCount = sentEmails.length;
    const duplicate = await request("/register/otp", details(1));
    assert.equal(duplicate.status, 409);
    assert.equal(sentEmails.length, sendCount);
    assert.equal((await request("/register", body)).status, 400);
    assert.equal((await request("/login", details(1))).status, 200);
    assert.equal((await request("/login", { ...details(1), Password: "exact password" })).status, 401);
    assert.equal((await request("/login", { ...details(1), AccountType: "admin" })).status, 401);
    assert.equal((await request("/profile", null, token)).data.Email, user.Email.toUpperCase());
    assert.equal((await request("/profile", { ...user, UserName: "Changed", Role: "admin" }, token, "PUT")).data.Role, "citizen");
    assert.equal((await request("/profile", null, token)).data.UserName, "Changed");
    const sqlToken = jwt.sign({ User_ID: user.User_ID }, process.env.JWT_SECRET);
    assert.equal((await request("/profile", null, sqlToken)).status, 401);
    assert.equal((await request("/reports", null, token)).status, 503);
    assert.equal((await request("/admin/users", null, token)).status, 503);
    process.env.AUTH_STORE = "sql";
    assert.equal((await request("/profile", null, token)).status, 401);
    process.env.AUTH_STORE = "json";

    // Concurrent writes preserve both users; replaying one challenge cannot create duplicates.
    const challenges = await Promise.all([2, 3].map((n) => request("/register/otp", details(n))));
    const results = await Promise.all(challenges.map((c, i) => request("/register", {
      ...details(i + 2), Challenge_ID: c.data.challenge_id, OTP: codes.get(details(i + 2).Email),
    })));
    assert.ok(results.every((r) => r.status === 201));
    const store = JSON.parse(await fs.readFile(process.env.USER_STORE_FILE, "utf8"));
    assert.equal(store.users.length, 3);
    assert.equal(new Set(store.users.map((u) => u.User_ID)).size, 3);
    assert.ok(store.users.every((u) => u.Password.startsWith("$2") && u.Password !== details(1).Password));
    assert.ok(store.challenges.every((c) => c.hash === null));
    const second = results[0].data;
    assert.equal((await request("/profile", { ...second.user, Email: user.Email }, second.token, "PUT")).status, 409);

    const expired = await request("/register/otp", details(4));
    const current = JSON.parse(await fs.readFile(process.env.USER_STORE_FILE, "utf8"));
    current.challenges.find((c) => c.id === expired.data.challenge_id).expires = 0;
    await fs.writeFile(process.env.USER_STORE_FILE, JSON.stringify(current));
    assert.equal((await request("/register", { ...details(4), Challenge_ID: expired.data.challenge_id, OTP: codes.get(details(4).Email) })).status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith("roadsense-accounts-"));
    await fs.rm(directory, { recursive: true, force: true });
    for (const key of ["AUTH_STORE", "USER_STORE_FILE", "JWT_SECRET"]) {
      if (previous[key] === undefined) delete process.env[key]; else process.env[key] = previous[key];
    }
  }
});

test("startup falls back only for connection failures, preserving schema errors", /* Check that startup falls back only for connection failures, preserving schema errors. */ async () => {
  const storage = require("../../Authentication/storage");
  const original = process.env.ALLOW_JSON_FALLBACK;
  process.env.ALLOW_JSON_FALLBACK = "false";
  await assert.rejects(storage.initializeStorage(async () => { throw Object.assign(new Error("offline"), { code: "ESOCKET" }); }), /offline/);
  process.env.ALLOW_JSON_FALLBACK = "true";
  await assert.rejects(storage.initializeStorage(async () => { throw new Error("schema invalid"); }), /schema invalid/);
  await storage.initializeStorage(async () => { throw Object.assign(new Error("offline"), { code: "ESOCKET" }); });
  assert.equal(storage.isFallback(), true);
  if (original === undefined) delete process.env.ALLOW_JSON_FALLBACK; else process.env.ALLOW_JSON_FALLBACK = original;
});
