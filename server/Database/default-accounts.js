// Seeds default admin/personnel accounts transactionally, preserving existing passwords, profiles and matching roles.
const sql = require("mssql");
const bcrypt = require("bcryptjs");

const defaultAccounts = [
  { name: "Test Admin", email: "admin@gmail.com", password: "admin@gmail.com4545", role: "admin" },
  { name: "Test Personnel 1", email: "personal1@gmail.com", password: "personal4545", role: "personnel" },
  { name: "Test Personnel 2", email: "personal2@gmail.com", password: "personal4545", role: "personnel" },
];

// Hash default passwords and insert missing default accounts in one transaction.
async function seedDefaultAccounts(pool, accounts = defaultAccounts) {
  const hashed = await Promise.all(accounts.map(/* Prepare a bcrypt hash for this default account. */ async (account) => ({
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
            THROW 50001, 'A default email already belongs to an account with another role. No accounts were changed.', 1;
          IF @ID IS NULL
          BEGIN
            INSERT INTO dbo.Users (UserName, Email, Password, Role) VALUES (@UserName, @Email, @Password, @Role);
          END;`);
    }
    await transaction.commit();
  } catch (error) {
    if (!rolledBack) await transaction.rollback();
    throw error;
  }
}

module.exports = { seedDefaultAccounts };

