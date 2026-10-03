// Seed independent accounts without overwriting passwords, profiles or deletion state.
const sql = require("mssql");
const bcrypt = require("bcryptjs");
const { accountTable, ALL_ACCOUNTS, transaction, assertEmailAvailable } = require("../Authentication/accounts");
const defaultAccounts = [
  { name: "Test Admin", email: "admin@gmail.com", password: "admin@gmail.com4545", role: "admin" },
  { name: "Test Personnel 1", email: "personal1@gmail.com", password: "personal4545", role: "personnel" },
  { name: "Test Personnel 2", email: "personal2@gmail.com", password: "personal4545", role: "personnel" },
];
async function seedDefaultAccounts(pool, accounts = defaultAccounts) {
  const hashed = await Promise.all(accounts.map(async (account) => ({
    ...account, email: account.email.trim().toLowerCase(), hash: await bcrypt.hash(account.password, 10),
  })));
  return transaction(pool, async (tx) => {
    for (const value of hashed) {
      const account = accountTable(value.role);
      const existing = (await new sql.Request(tx).input("Email", sql.VarChar(254), value.email)
        .query(`SELECT Role FROM (${ALL_ACCOUNTS}) a WHERE Email = @Email`)).recordset[0];
      if (existing) {
        if (existing.Role !== value.role) throw new Error("A default email already belongs to another role. No accounts were changed.");
        continue;
      }
      await assertEmailAvailable(tx, value.email);
      await new sql.Request(tx).input("Email", sql.VarChar(254), value.email)
        .input("Name", sql.NVarChar(100), value.name).input("Hash", sql.VarChar(255), value.hash)
        .query(`INSERT INTO dbo.${account.table} (${account.name}, Email, Password_Hash) VALUES (@Name, @Email, @Hash)`);
    }
  });
}
module.exports = { seedDefaultAccounts };
