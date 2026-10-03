// Creates the database if needed, applies ordered SQL migrations and seeds the existing demo staff accounts.
const fs = require("node:fs/promises");
const path = require("node:path");
const { getPool } = require("../Connection");
const { getSetupPool } = require("./bootstrap");
const { seedTestAccounts } = require("../tests/fixtures/seed-test-accounts");
// Apply the SQL migrations in dependency order and ensure demo staff accounts exist.
async function setupDatabase() {
  const pool = await getSetupPool();
  await pool
    .request()
    .batch(await fs.readFile(path.join(__dirname, "./schema.sql"), "utf8"));
  await pool.request().batch(await fs.readFile(path.join(__dirname, "./staff.sql"), "utf8"));
  await pool.request().batch(await fs.readFile(path.join(__dirname, "./accounts.sql"), "utf8"));
  await pool.request().batch(await fs.readFile(path.join(__dirname, "./report-protection.sql"), "utf8"));
  await pool.request().batch(await fs.readFile(path.join(__dirname, "./report-time.sql"), "utf8"));
  await pool.request().batch(await fs.readFile(path.join(__dirname, "./signup-otp.sql"), "utf8"));
  await pool.request().batch(await fs.readFile(path.join(__dirname, "./report-groups.sql"), "utf8"));
  await pool.request().batch(await fs.readFile(path.join(__dirname, "./report-lifecycle.sql"), "utf8"));
  await seedTestAccounts(pool);
}
if (require.main === module) {
  setupDatabase()
    .then(/* Report successful setup and close the command-line database connection. */ async () => {
      console.log("Database and all application tables are ready.");
      await (await getPool()).close();
    })
    .catch(/* Report setup failure and set a failing exit code. */ (error) => {
      console.error("Database setup failed:", error.message);
      process.exitCode = 1;
    });
}
module.exports = { setupDatabase };
