// Local operator command: change an existing account's role and staff membership.
const { setAccountRole } = require("./account-role");
const { getPool } = require("../Connection");
const { setupDatabase } = require("./setup");

async function main() {
  const [email, role] = process.argv.slice(2);
  if (!email || !["citizen", "personnel", "admin"].includes(role)) {
    throw new Error("Usage: npm run user:role --prefix server -- <email> <citizen|personnel|admin>");
  }
  let pool;
  try {
    pool = await getPool();
    await setupDatabase();
    const id = await setAccountRole(pool, email, role);
    if (!id) throw new Error("Account not found. Register it first.");
    console.log(`Account #${id} is now ${role}. Refresh the app to load its dashboard.`);
  } finally {
    if (pool) await pool.close();
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
