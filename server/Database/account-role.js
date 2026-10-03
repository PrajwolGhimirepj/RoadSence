// Changes an account role and its Admin/Personnel membership together in one SQL transaction.
const sql = require("mssql");

// Keep the shared identity and its staff membership in one transaction.
// Update an account role and its staff membership atomically by normalized email.
async function setAccountRole(pool, email, role) {
  if (!["citizen", "personnel", "admin"].includes(role)) throw new Error("Invalid account role");
  const result = await pool.request()
    .input("Email", sql.VarChar(254), email.trim().toLowerCase())
    .input("Role", sql.VarChar(20), role)
    .query(`
      SET XACT_ABORT ON;
      BEGIN TRANSACTION;
      DECLARE @ID INT;
      SELECT @ID = User_ID FROM dbo.Users WITH (UPDLOCK, HOLDLOCK) WHERE Email = @Email;
      UPDATE dbo.Users SET Role = @Role WHERE User_ID = @ID;
      DELETE FROM dbo.Admin WHERE User_ID = @ID;
      DELETE FROM dbo.Personnel WHERE User_ID = @ID;
      IF @ID IS NOT NULL AND @Role = 'admin' INSERT INTO dbo.Admin (User_ID) VALUES (@ID);
      IF @ID IS NOT NULL AND @Role = 'personnel' INSERT INTO dbo.Personnel (User_ID) VALUES (@ID);
      COMMIT;
      SELECT @ID AS User_ID;`);
  return result.recordset[0].User_ID;
}
module.exports = { setAccountRole };
