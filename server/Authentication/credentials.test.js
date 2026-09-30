const assert = require("node:assert/strict");
const { test } = require("node:test");
const bcrypt = require("bcryptjs");

// Keep authentication checks isolated from the real database, user file and JWT secret.
let storedUser;
let databaseCalls = 0;
let databaseUnavailable = false;
let fallbackRegistration;
const pool = {
  request() {
    databaseCalls += 1;
    if (databaseUnavailable) throw new Error("Database unavailable");
    const inputs = {};
    return {
      input(name, type, value) {
        inputs[name] = value;
        return this;
      },
      async query(query) {
        if (query.startsWith("INSERT")) {
          storedUser = { id: 1, ...inputs };
          return { recordset: [storedUser] };
        }
        return { recordset: storedUser?.email === inputs.email ? [storedUser] : [] };
      },
    };
  },
};
const stubs = {
  "../Connection": { poolPromise: Promise.resolve(pool) },
  "./session": { generateSessionToken: (user) => ({ token: "test-token", user: { id: user.id, email: user.email } }) },
  "./userStore": {
    registerUserFallback: (email, password) => {
      if (!fallbackRegistration) throw new Error("Unexpected fallback");
      return fallbackRegistration(email, password);
    },
    loginUserFallback: () => { throw new Error("Unexpected fallback"); },
  },
};
const originals = [];
for (const [path, exports] of Object.entries(stubs)) {
  const id = require.resolve(path);
  originals.push([id, require.cache[id]]);
  require.cache[id] = { id, filename: id, loaded: true, exports };
}
const { registerUser } = require("./userRegistration");
const { loginUser } = require("./userLogin");
for (const [id, original] of originals) {
  if (original) require.cache[id] = original;
  else delete require.cache[id];
}

async function invoke(handler, body) {
  const response = {
    status(code) { this.code = code; return this; },
    json(value) { this.body = value; return this; },
  };
  await handler({ body }, response);
  return response;
}

test("both endpoints reject invalid fields before accessing storage", async () => {
  const cases = [
    undefined, {}, { email: [], password: {} },
    { email: "person@example.com", password: "        " },
    { email: "person@example.com", password: "short" },
    { email: "person@example.com", password: "a".repeat(73) },
    { email: "person@example.com", password: "😀".repeat(19) },
    ...["person", "person@", "person@example", "person@-example.com", "a..b@example.com", ".a@example.com", "a.@example.com", "a b@example.com", "a".repeat(65) + "@example.com"].map((email) => ({ email, password: "password123" })),
  ];
  databaseCalls = 0;
  for (const handler of [registerUser, loginUser]) {
    for (const body of cases) {
      const response = await invoke(handler, body);
      assert.equal(response.code, 400, JSON.stringify(body));
      assert.ok(response.body.error);
      assert.ok(Object.keys(response.body.errors).length);
    }
  }
  assert.equal(databaseCalls, 0);
});

test("shared rules normalize emails and preserve passwords at valid boundaries", async () => {
  const { validateCredentials } = await import("../../shared/credentials.mjs");
  for (const password of ["12345678", "a".repeat(72), "😀".repeat(18), " password123 "]) {
    const result = validateCredentials({ email: " Person+tag@Example.COM ", password });
    assert.deepEqual(result.errors, {});
    assert.equal(result.email, "person+tag@example.com");
    assert.equal(result.password, password);
  }
});

test("signup hashes the exact password; login verifies it and rejects incorrect credentials", async () => {
  storedUser = undefined;
  const password = " password123 ";
  const signup = await invoke(registerUser, { email: " Person@Example.COM ", password });
  assert.equal(signup.code, 201);
  assert.equal(storedUser.email, "person@example.com");
  assert.notEqual(storedUser.password, password);
  assert.ok(await bcrypt.compare(password, storedUser.password));

  const login = await invoke(loginUser, { email: " PERSON@EXAMPLE.COM ", password });
  assert.equal(login.code, 200);
  assert.equal(login.body.user.email, "person@example.com");

  for (const body of [
    { email: "person@example.com", password: password.trim() },
    { email: "person@example.com", password: "wrong-password" },
    { email: "unknown@example.com", password },
  ]) {
    const response = await invoke(loginUser, body);
    assert.equal(response.code, 401);
    assert.equal(response.body.error, "Invalid credentials");
    assert.equal(response.body.token, undefined);
  }

  const duplicate = await invoke(registerUser, { email: "PERSON@example.com", password });
  assert.equal(duplicate.code, 409);
});

test("fallback signup returns a session after validating credentials", async (t) => {
  t.mock.method(console, "warn", () => {});
  databaseUnavailable = true;
  fallbackRegistration = (email, password) => {
    assert.equal(email, "fallback@example.com");
    assert.equal(password, " password123 ");
    return { exists: false, user: { id: 2, email } };
  };
  try {
    const response = await invoke(registerUser, {
      email: " FALLBACK@example.com ", password: " password123 ",
    });
    assert.equal(response.code, 201);
    assert.equal(response.body.token, "test-token");
    assert.equal(response.body.user.email, "fallback@example.com");
  } finally {
    databaseUnavailable = false;
    fallbackRegistration = undefined;
  }
});
