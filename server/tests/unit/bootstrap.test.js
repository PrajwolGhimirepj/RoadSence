// Checks database creation, connection recovery and identifier quoting with Node assertions and controlled fixtures.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { getSetupPool } = require("../../Database/bootstrap");

// Create controlled fixture data for the scenarios in this test.
function fixture({ name = "RoadSense", existing = false, initialError, createError, masterError } = {}) {
  const loginError = initialError || Object.assign(new Error("Cannot open database"), { code: "ELOGIN" });
  const state = { connections: 0, closed: false, batches: [], inputs: [] };
  const target = {};
  const options = {
    databaseConfig: { database: name, server: "test-host", options: { encrypt: true } },
    // Simulate a database connection for the setup test.
    connect: async () => {
      if (++state.connections === 1) throw loginError;
      return target;
    },
    Pool: class {
      // Record the master-database configuration passed to the fake pool.
      constructor(config) { state.masterConfig = config; }
      // Simulate a database connection for the setup test.
      async connect() { if (masterError) throw masterError; }
      // Record closure of the fake database pool.
      async close() { state.closed = true; }
      // Create a fake SQL request that records setup queries and parameters.
      request() {
        return {
          // Accept fixture SQL parameters and preserve the mock request chain.
          input(key, type, value) { state.inputs.push({ key, value }); return this; },
          // Return controlled SQL results for the test request.
          async query() { return { recordset: existing ? [{ name }] : [] }; },
          // Record or simulate a database setup batch for the test.
          async batch(statement) {
            state.batches.push(statement);
            if (createError) throw createError;
          },
        };
      }
    },
  };
  return { options, state, target, loginError };
}

test("creates a missing database through master and reconnects to the target", /* Check that creates a missing database through master and reconnects to the target. */ async () => {
  const { options, state, target } = fixture();
  assert.equal(await getSetupPool(options), target);
  assert.equal(state.masterConfig.database, "master");
  assert.equal(state.masterConfig.server, "test-host");
  assert.deepEqual(state.masterConfig.options, { encrypt: true });
  assert.deepEqual(state.inputs, [{ key: "databaseName", value: "RoadSense" }]);
  assert.deepEqual(state.batches, ["CREATE DATABASE [RoadSense]"]);
  assert.equal(state.connections, 2);
  assert.equal(state.closed, true);
});

test("quotes database names as a single identifier", /* Check that quotes database names as a single identifier. */ async () => {
  const { options, state } = fixture({ name: "Road]; SELECT 1;--" });
  await getSetupPool(options);
  assert.deepEqual(state.batches, ["CREATE DATABASE [Road]]; SELECT 1;--]"]);
});

test("rejects missing and invalid database names before connecting", /* Check that rejects missing and invalid database names before connecting. */ async () => {
  for (const database of [undefined, "", "   ", "a".repeat(129)]) {
    const { options, state } = fixture();
    options.databaseConfig.database = database;
    await assert.rejects(getSetupPool(options), /Set DB_NAME/);
    assert.equal(state.connections, 0);
    assert.equal(state.masterConfig, undefined);
  }
});

test("an accessible database needs no master connection", /* Check that an accessible database needs no master connection. */ async () => {
  const { options, state, target } = fixture();
  options.connect = async () => target;
  assert.equal(await getSetupPool(options), target);
  assert.equal(state.masterConfig, undefined);
});

test("an inaccessible existing database preserves the original connection failure", /* Check that an inaccessible existing database preserves the original connection failure. */ async () => {
  const { options, state, loginError } = fixture({ existing: true });
  await assert.rejects(getSetupPool(options), error => error === loginError);
  assert.deepEqual(state.batches, []);
  assert.equal(state.closed, true);
});

test("creation permission failures give setup guidance and close master", /* Check that creation permission failures give setup guidance and close master. */ async () => {
  const denied = Object.assign(new Error("CREATE DATABASE permission denied"), { number: 262 });
  const { options, state } = fixture({ createError: denied });
  await assert.rejects(getSetupPool(options), error => /permission to create databases/.test(error.message) && error.cause === denied);
  assert.equal(state.closed, true);
  assert.equal(state.connections, 1);
});

test("a database created concurrently is reused", /* Check that a database created concurrently is reused. */ async () => {
  const { options, state, target } = fixture({ createError: Object.assign(new Error("Already exists"), { number: 1801 }) });
  assert.equal(await getSetupPool(options), target);
  assert.equal(state.closed, true);
});

test("network errors do not trigger database creation", /* Check that network errors do not trigger database creation. */ async () => {
  const failure = Object.assign(new Error("Connection timeout"), { code: "ETIMEOUT" });
  const { options, state } = fixture({ initialError: failure });
  await assert.rejects(getSetupPool(options), error => error === failure);
  assert.equal(state.masterConfig, undefined);
});

test("master login failures are preserved and the temporary pool is closed", /* Check that master login failures are preserved and the temporary pool is closed. */ async () => {
  const failure = new Error("Login failed");
  const { options, state } = fixture({ masterError: failure });
  await assert.rejects(getSetupPool(options), error => error === failure);
  assert.equal(state.closed, true);
  assert.deepEqual(state.batches, []);
});
