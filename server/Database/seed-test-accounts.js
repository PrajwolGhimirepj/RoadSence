const sql = require("mssql");
const bcrypt = require("bcryptjs");
const { getPool } = require("../Connection");
const { setupDatabase } = require("./setup");

const testAccounts = [
  { name: "Test Admin", email: "admin@gmail.com", password: "admin@gmail.com4545", role: "admin" },
  { name: "Test Personnel 1", email: "personal1@gmail.com", password: "personal4545", role: "personnel" },
  { name: "Test Personnel 2", email: "personal2@gmail.com", password: "personal4545", role: "personnel" },
];

// Explicit local setup only: never recreate shared test accounts on server startup.
async function seedTestAccounts(pool, accounts = testAccounts) {
  if (process.env.NODE_ENV === "production") throw new Error("Test accounts cannot be seeded in production.");
  const hashed = await Promise.all(accounts.map(async (account) => ({
    ...account, hash: await bcrypt.hash(account.password, 10),
  })));
  const transaction = new sql.Transaction(pool);
  let rolledBack = false;
  transaction.on("rollback", () => { rolledBack = true; });
  await transaction.begin();
  try {
    for (const account of hashed) {
      await new sql.Request(transaction)
        .input("Email", sql.VarChar(254), account.email)
        .input("UserName", sql.NVarChar(100), account.name)
        .input("Password", sql.VarChar(255), account.hash)
        .input("Role", sql.VarChar(20), account.role)
        .query(`
          DECLARE @ID INT, @ExistingRole VARCHAR(20);
          SELECT @ID = User_ID, @ExistingRole = Role FROM dbo.Users WITH (UPDLOCK, HOLDLOCK) WHERE Email = @Email;
          IF @ID IS NOT NULL AND @ExistingRole <> @Role
            THROW 50001, 'A test email already belongs to an account with another role. No accounts were changed.', 1;
          IF @ID IS NULL
          BEGIN
            INSERT INTO dbo.Users (UserName, Email, Password, Role) VALUES (@UserName, @Email, @Password, @Role);
            SET @ID = SCOPE_IDENTITY();
          END;
          IF @Role = 'admin' AND NOT EXISTS (SELECT 1 FROM dbo.Admin WHERE User_ID = @ID)
            INSERT INTO dbo.Admin (User_ID) VALUES (@ID);
          IF @Role = 'personnel' AND NOT EXISTS (SELECT 1 FROM dbo.Personnel WHERE User_ID = @ID)
            INSERT INTO dbo.Personnel (User_ID) VALUES (@ID);`);
    }
    await transaction.commit();
  } catch (error) {
    if (!rolledBack) await transaction.rollback();
    throw error;
  }
}

if (require.main === module) {
  (async () => {
    let pool;
    try {
      if (process.env.NODE_ENV === "production") throw new Error("Test accounts cannot be seeded in production.");
      pool = await getPool();
      await setupDatabase();
      await seedTestAccounts(pool);
      console.log("Test admin and two personnel accounts are ready. Existing passwords and profiles were preserved.");
    } finally {
      if (pool) await pool.close();
    }
  })().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { seedTestAccounts };
