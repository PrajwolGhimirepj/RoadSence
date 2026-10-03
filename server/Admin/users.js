// Provides admin account listing and deletion through SQL, preserving protected accounts and report links.
const sql = require("mssql");
const { getPool } = require("../Connection");
const { reportID } = require("../Reports/controller");
const { GROUP_LOCK } = require("../Reports/groups");

// Return admin-visible account fields and report counts from SQL.
async function listUsers(req, res) {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT u.User_ID, u.UserName, u.Email, u.Role, u.Permission_Level, COUNT(r.Report_ID) AS Report_Count
    FROM dbo.Users u LEFT JOIN dbo.Reports r ON r.User_ID = u.User_ID
    GROUP BY u.User_ID, u.UserName, u.Email, u.Role, u.Permission_Level
    ORDER BY CASE u.Role WHEN 'admin' THEN 0 WHEN 'personnel' THEN 1 ELSE 2 END, u.User_ID`);
  return res.json(result.recordset);
}

// Delete an eligible account and its reports while preserving surviving group links and admin accounts.
async function deleteUser(req, res) {
  const id = reportID(req, res);
  if (id === null) return;
  if (id === req.user.User_ID)
    return res
      .status(400)
      .json({ error: "You cannot delete your own account." });
  const pool = await getPool();
  // Lock the target through deletion so a simultaneous promotion cannot delete an admin.
  const result = await pool.request().input("User_ID", sql.Int, id).query(`
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    ${GROUP_LOCK}
    DECLARE @Role VARCHAR(20);
    SELECT @Role = Role FROM dbo.Users WITH (UPDLOCK, HOLDLOCK) WHERE User_ID = @User_ID;
    IF @Role IS NULL
    BEGIN
      COMMIT; SELECT 404 AS Code; RETURN;
    END;
    IF @Role = 'admin'
    BEGIN
      COMMIT; SELECT 403 AS Code; RETURN;
    END;
    UPDATE master SET Revision = Revision + 1 FROM dbo.Reports master
      WHERE EXISTS (SELECT 1 FROM dbo.Reports child WHERE child.Master_Report_ID = master.Report_ID AND child.User_ID = @User_ID);
    UPDATE child SET Master_Report_ID = NULL, Revision = child.Revision + 1
      FROM dbo.Reports child JOIN dbo.Reports master ON child.Master_Report_ID = master.Report_ID
      WHERE master.User_ID = @User_ID;
    DELETE FROM dbo.Reports WHERE User_ID = @User_ID;
    DELETE FROM dbo.Users WHERE User_ID = @User_ID;
    COMMIT;
    SELECT 204 AS Code;`);
  const code = result.recordset[0].Code;
  if (code === 404)
    return res.status(404).json({ error: "Account not found." });
  if (code === 403)
    return res.status(403).json({ error: "Admin accounts cannot be deleted." });
  return res.status(204).end();
}
module.exports = { listUsers, deleteUser };
