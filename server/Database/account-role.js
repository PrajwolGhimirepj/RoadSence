// Updates an account role without changing its identity or report relationships.
const sql = require("mssql");
async function setAccountRole(pool, email, role) {
  if (!["citizen", "personnel", "admin"].includes(role)) throw new Error("Invalid account role");
  const result = await pool.request()
    .input("Email", sql.VarChar(254), email.trim().toLowerCase())
    .input("Role", sql.VarChar(20), role)
    .query(`UPDATE dbo.Users SET Role = @Role
      OUTPUT INSERTED.User_ID WHERE Email = @Email`);
  return result.recordset[0]?.User_ID ?? null;
}
module.exports = { setAccountRole };
