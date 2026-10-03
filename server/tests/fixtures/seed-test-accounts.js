// Seeds demo admin/personnel accounts transactionally, preserving existing passwords, profiles and matching roles.
const sql = require("mssql");
const bcrypt = require("bcryptjs");

const testAccounts = [
  { name: "Test Admin", email: "admin@gmail.com", password: "admin@gmail.com4545", role: "admin" },
  { name: "Test Personnel 1", email: "personal1@gmail.com", password: "personal4545", role: "personnel" },
  { name: "Test Personnel 2", email: "personal2@gmail.com", password: "personal4545", role: "personnel" },
];

// Hash fixture passwords and insert missing demo accounts and staff memberships in one transaction.
async function seedTestAccounts(pool, accounts = testAccounts) {
  const hashed = await Promise.all(accounts.map(/* Prepare a bcrypt hash for this demo account. */ async (account) => ({
    ...account, hash: await bcrypt.hash(account.password, 10),
  })));
  const transaction = new sql.Transaction(pool);
  let rolledBack = false;
  transaction.on("rollback", /* Avoid rolling back a transaction twice. */ () => { rolledBack = true; });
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

module.exports = { seedTestAccounts };

if (require.main === module) {
  (/* Run database setup when this fixture is invoked as an operator command. */ async () => {
    const { setupDatabase } = require("../../Database/setup");
    await setupDatabase();
    console.log("Default admin and personnel accounts are ready. Existing passwords and profiles were preserved.");
  })().catch(/* Report seeding failure to the command-line caller. */ (error) => { console.error(error.message); process.exitCode = 1; });
}
