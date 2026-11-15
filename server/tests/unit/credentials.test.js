// Checks credential validation and signed-session checks with Node assertions and controlled fixtures.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { generateSessionToken } = require("../../Authentication/session");
const verifyToken = require("../../Authentication/verifyToken");

test("credentials normalize email and preserve exact passwords", /* Check that credentials normalize email and preserve exact passwords. */ async () => {
  const { validateCredentials } = await import("../../../shared/credentials.mjs");
  for (const password of ["12345678", "a".repeat(72), "😀".repeat(18), " password123 "]) {
    const result = validateCredentials({ email: " Person+tag@Gmail.COM ", password });
    assert.deepEqual(result.errors, {});
    assert.equal(result.email, "person+tag@gmail.com");
    assert.equal(result.password, password);
  }
  const hash = await bcrypt.hash(" password123 ", 4);
  assert.ok(await bcrypt.compare(" password123 ", hash));
  assert.equal(await bcrypt.compare("password123", hash), false);
});

test("invalid email, blank passwords and bcrypt byte overflow are rejected", /* Check that invalid email, blank passwords and bcrypt byte overflow are rejected. */ async () => {
  const { validateCredentials } = await import("../../../shared/credentials.mjs");
  for (const email of ["person", "person@", "person@example", "person@-example.com", "a..b@example.com", ".a@example.com", "a.@example.com", "a b@example.com", "a".repeat(65) + "@example.com"]) {
    assert.ok(validateCredentials({ email, password: "password123" }).errors.email);
  }
  for (const email of ["person@example.com", "person@googlemail.com", "person@sub.gmail.com", "person@gmail.com.example.com"]) {
    assert.match(validateCredentials({ email, password: "password123" }).errors.email, /@gmail\.com/);
  }
  for (const password of [undefined, {}, "        ", "short", "a".repeat(73), "😀".repeat(19)]) {
    assert.ok(validateCredentials({ email: "person@gmail.com", password }).errors.password);
  }
});

test("User schema requires a name and exposes only safe profile fields in sessions", /* Check that User schema requires a name and exposes only safe profile fields in sessions. */ async () => {
  const { validateUser } = await import("../../../shared/schema.mjs");
  assert.ok(validateUser({ Email: "a@gmail.com", Password: "password123" }, { registration: true }).errors.UserName);
  const { value, errors } = validateUser({ UserName: " Driver ", Email: " A@GMAIL.COM ", Password: "password123", Profile_Image: "https://example.com/avatar.png" }, { registration: true });
  assert.deepEqual(errors, {});
  assert.equal(value.UserName, "Driver");
  assert.equal(value.Email, "a@gmail.com");
  process.env.JWT_SECRET = "unit-test-secret-not-for-production";
  const session = generateSessionToken({ User_ID: 7, ...value });
  assert.deepEqual(Object.keys(session.user).sort(), ["Email", "Profile_Image", "Role", "UserName", "User_ID"]);
  assert.equal(session.user.Permission_Level, undefined);
  assert.equal(session.user.Role, "citizen");
  assert.equal(jwt.verify(session.token, process.env.JWT_SECRET).Account_ID, 7);
});

test("authentication rejects missing, invalid, expired and legacy tokens", /* Check that authentication rejects missing, invalid, expired and legacy tokens. */ async (t) => {
  process.env.JWT_SECRET = "unit-test-secret-not-for-production";
  const expired = jwt.sign({ User_ID: 1 }, process.env.JWT_SECRET, { expiresIn: -1 });
  const legacy = jwt.sign({ id: 1 }, process.env.JWT_SECRET);
  for (const authorization of [undefined, "Basic token", "Bearer invalid", `Bearer ${expired}`, `Bearer ${legacy}`]) {
    let status;
    await verifyToken({ headers: { authorization } }, { /* Record the response status and preserve the mock response chain. */ status(code) { status = code; return this; }, /* Return or record the JSON payload used by the test response. */ json() {} }, () => assert.fail("Should not authenticate"));
    assert.equal(status, 401);
  }
  t.mock.method(require("../../Authentication/accounts"), "findActiveAccount", async () => ({ User_ID: 7, Role: "citizen" }));
  const token = generateSessionToken({ User_ID: 7 }).token;
  const req = { headers: { authorization: `Bearer ${token}` } };
  let passed = false;
  await verifyToken(req, {}, () => { passed = true; });
  assert.ok(passed);
  assert.deepEqual(req.user, { User_ID: 7, Role: "citizen" });
});
