// Test-only provisioning and cleanup. Production never changes an account's table or role.
const sql = require("mssql");
const { seedDefaultAccounts } = require("../../Database/default-accounts");
const { ALL_ACCOUNTS, accountTable } = require("../../Authentication/accounts");
const { generateSessionToken } = require("../../Authentication/session");
async function staffFixture(pool, session, role) {
  // Used only immediately after signup, before this fixture has reports or actions.
  await pool.request().input("Email", sql.VarChar(254), session.user.Email)
    .query("DELETE FROM dbo.Users WHERE Email = @Email");
  await seedDefaultAccounts(pool, [{ name: session.user.UserName, email: session.user.Email, password: "test-password123", role }]);
  const account = (await pool.request().input("Email", sql.VarChar(254), session.user.Email)
    .query(`SELECT * FROM (${ALL_ACCOUNTS}) a WHERE Email = @Email`)).recordset[0];
  Object.assign(session, generateSessionToken(account));
}
async function disableFixture(pool, session) {
  const { table, id } = accountTable(session.user.Role);
  await pool.request().input("ID", sql.Int, session.user.User_ID)
    .query(session.user.Role === "citizen"
      ? `UPDATE dbo.Users SET Deleted_At = SYSUTCDATETIME() WHERE User_ID = @ID`
      : `DELETE FROM dbo.${table} WHERE ${id} = @ID`);
}
async function purgeReports(pool, id) {
  await pool.request().input("ID", sql.Int, id).query(`
    DELETE FROM dbo.Report_Actions WHERE Report_ID IN (SELECT Report_ID FROM dbo.Reports WHERE User_ID = @ID);
    UPDATE dbo.Reports SET Master_Report_ID = NULL WHERE Master_Report_ID IN (SELECT Report_ID FROM dbo.Reports WHERE User_ID = @ID);
    DELETE FROM dbo.Reports WHERE User_ID = @ID;`);
}
async function purgeFixture(pool, email) {
  await pool.request().input("Email", sql.VarChar(254), email).query(`
    DELETE FROM dbo.Report_Actions WHERE
      Report_ID IN (SELECT r.Report_ID FROM dbo.Reports r JOIN dbo.Users u ON u.User_ID = r.User_ID WHERE u.Email = @Email)
      OR Actor_User_ID IN (SELECT User_ID FROM dbo.Users WHERE Email = @Email)
      OR Actor_Personnel_ID IN (SELECT Personnel_ID FROM dbo.Personnel WHERE Email = @Email);
    UPDATE dbo.Reports SET Master_Report_ID = NULL WHERE Master_Report_ID IN
      (SELECT r.Report_ID FROM dbo.Reports r JOIN dbo.Users u ON u.User_ID = r.User_ID WHERE u.Email = @Email);
    DELETE FROM dbo.Reports WHERE User_ID IN (SELECT User_ID FROM dbo.Users WHERE Email = @Email);
    DELETE FROM dbo.Signup_Challenges WHERE Email = @Email;
    DELETE FROM dbo.Users WHERE Email = @Email;
    DELETE FROM dbo.Admin WHERE Email = @Email;
    DELETE FROM dbo.Personnel WHERE Email = @Email;`);
}
module.exports = { staffFixture, disableFixture, purgeFixture, purgeReports };
