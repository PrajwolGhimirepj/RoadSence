// Creates the seven-table schema and staff accounts; older schemas require an explicit reset.
const fs = require("node:fs/promises");
const path = require("node:path");
const { getPool } = require("../Connection");
const { getSetupPool } = require("./bootstrap");
const { seedDefaultAccounts } = require("./default-accounts");
// Normal startup preserves data; reset is an explicit development operation.
async function setupDatabase({ reset = false } = {}) {
  const pool = await getSetupPool();
  if (reset) {
    await pool
      .request()
      .batch(await fs.readFile(path.join(__dirname, "reset.sql"), "utf8"));
  } else {
    const legacy = await pool.request().query(`SELECT 1 AS Legacy
      WHERE OBJECT_ID('dbo.Report_Submissions', 'U') IS NOT NULL
         OR OBJECT_ID('dbo.User', 'U') IS NOT NULL
         OR (OBJECT_ID('dbo.Users', 'U') IS NOT NULL AND COL_LENGTH('dbo.Users', 'Password_Hash') IS NULL)
         OR COL_LENGTH('dbo.Admin', 'Deleted_At') IS NOT NULL
         OR COL_LENGTH('dbo.Personnel', 'Deleted_At') IS NOT NULL
         OR (OBJECT_ID('dbo.Reports', 'U') IS NOT NULL AND COL_LENGTH('dbo.Reports', 'Archived_At') IS NULL)
         OR (OBJECT_ID('dbo.Report_Actions', 'U') IS NOT NULL AND
           (COL_LENGTH('dbo.Report_Actions', 'Actor_Admin_ID') IS NOT NULL
             OR COL_LENGTH('dbo.Report_Actions', 'Notes') IS NOT NULL
             OR COL_LENGTH('dbo.Report_Actions', 'Previous_Status') IS NOT NULL
             OR COL_LENGTH('dbo.Report_Actions', 'New_Status') IS NOT NULL
             OR COL_LENGTH('dbo.Report_Actions', 'Status') IS NULL))`);
    if (legacy.recordset.length) {
      throw new Error(
        "An older RoadSence schema exists. Use a new DB_NAME or run npm run db:reset --prefix server to discard application data and create the seven-table schema. No migrations are performed.",
      );
    }
  }
  await pool
    .request()
    .batch(await fs.readFile(path.join(__dirname, "./schema.sql"), "utf8"));
  await seedDefaultAccounts(pool);
}
if (require.main === module) {
  setupDatabase({ reset: process.argv.includes("--reset") })
    .then(
      /* Report successful setup and close the command-line database connection. */ async () => {
        console.log(
          "Seven-table schema ready; separate admin and personnel logins seeded.",
        );
        await (await getPool()).close();
      },
    )
    .catch(
      /* Report setup failure and release any open pool. */ async (error) => {
        console.error("Database setup failed:", error.message);
        await getPool()
          .then((pool) => pool.close())
          .catch(() => {});
        process.exitCode = 1;
      },
    );
}
module.exports = { setupDatabase };
