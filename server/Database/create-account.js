// Local operator provisioning. Password comes from the environment, never output.
const { getPool } = require("../Connection");
const { setupDatabase } = require("./setup");
const { seedDefaultAccounts } = require("./default-accounts");
async function main() {
  const [role, email, name] = process.argv.slice(2);
  const password = process.env.ROADSENCE_ACCOUNT_PASSWORD;
  const { validateUser } = await import("../../shared/schema.mjs");
  const { value, errors } = validateUser({ UserName: name, Email: email, Password: password }, { registration: true });
  if (!["admin", "personnel"].includes(role) || Object.keys(errors).length)
    throw new Error("Set ROADSENCE_ACCOUNT_PASSWORD, then run npm run account:create --prefix server -- <admin|personnel> <email> <name>. Use valid signup fields.");
  try {
    await setupDatabase();
    await seedDefaultAccounts(await getPool(), [{ role, name: value.UserName, email: value.Email, password: value.Password }]);
    console.log(`${role} account ready. Existing credentials and deletion state are preserved.`);
  } finally {
    await getPool().then((pool) => pool.close()).catch(() => {});
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
