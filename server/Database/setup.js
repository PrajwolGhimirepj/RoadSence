const fs = require("node:fs/promises");
const path = require("node:path");
const { getPool } = require("../Connection");
async function setupDatabase() {
  const pool = await getPool();
  await pool
    .request()
    .batch(await fs.readFile(path.join(__dirname, "schema.sql"), "utf8"));
  await pool.request().batch(await fs.readFile(path.join(__dirname, "staff.sql"), "utf8"));
  await pool.request().batch(await fs.readFile(path.join(__dirname, "accounts.sql"), "utf8"));
  await pool.request().batch(await fs.readFile(path.join(__dirname, "report-protection.sql"), "utf8"));
  await pool.request().batch(await fs.readFile(path.join(__dirname, "signup-otp.sql"), "utf8"));
}
if (require.main === module) {
  setupDatabase()
    .then(async () => {
      console.log("Users, Reports, Admin and Personnel tables are ready.");
      await (await getPool()).close();
    })
    .catch((error) => {
      console.error("Database setup failed:", error.message);
      process.exitCode = 1;
    });
}
module.exports = { setupDatabase };
