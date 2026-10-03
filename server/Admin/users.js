// Admins see active accounts across independent tables; personnel deletion preserves review history.
const sql = require("mssql");
const { getPool } = require("../Connection");
const { accountTable, ALL_ACCOUNTS } = require("../Authentication/accounts");
const { reportID } = require("../Reports/controller");
const { groupTransaction } = require("../Reports/groups");
async function listUsers(req, res) {
  const result = await (await getPool()).request().query(`SELECT a.User_ID, a.UserName, a.Email, a.Role,
    CASE WHEN a.Role = 'citizen' THEN (SELECT COUNT(*) FROM dbo.Reports r
      WHERE r.User_ID = a.User_ID AND r.Archived_At IS NULL) ELSE 0 END AS Report_Count
    FROM (${ALL_ACCOUNTS}) a WHERE a.Deleted_At IS NULL
    ORDER BY CASE a.Role WHEN 'admin' THEN 0 WHEN 'personnel' THEN 1 ELSE 2 END, a.User_ID`);
  return res.json(result.recordset);
}
async function deleteUser(req, res) {
  const id = reportID(req, res);
  if (id === null) return;
  const role = req.params.role;
  if (!["citizen", "admin", "personnel"].includes(role)) return res.status(400).json({ error: "Invalid account type." });
  if (role === req.user.Role && id === req.user.User_ID)
    return res.status(400).json({ error: "You cannot delete your own account." });
  if (role === "admin") return res.status(403).json({ error: "Admin accounts cannot be deleted." });
  const table = accountTable(role);
  const changed = await groupTransaction(await getPool(), async (tx) => {
    const request = new sql.Request(tx).input("ID", sql.Int, id);
    const account = (await request.query(role === "personnel"
      ? `DELETE FROM dbo.Personnel OUTPUT DELETED.Personnel_ID WHERE Personnel_ID = @ID`
      : `UPDATE dbo.${table.table} SET Deleted_At = SYSUTCDATETIME()
          OUTPUT INSERTED.${table.id} WHERE ${table.id} = @ID AND Deleted_At IS NULL`)).recordset[0];
    if (!account) return false;
    if (role === "citizen") await request.query(`
      UPDATE master SET Revision = Revision + 1 FROM dbo.Reports master
        WHERE master.Archived_At IS NULL AND EXISTS (SELECT 1 FROM dbo.Reports child
          WHERE child.Master_Report_ID = master.Report_ID AND child.User_ID = @ID AND child.Archived_At IS NULL);
      UPDATE child SET Master_Report_ID = NULL, Revision = child.Revision + 1
        FROM dbo.Reports child JOIN dbo.Reports master ON child.Master_Report_ID = master.Report_ID
        WHERE master.User_ID = @ID AND child.Archived_At IS NULL;
      UPDATE dbo.Reports SET Archived_At = SYSDATETIMEOFFSET(), Master_Report_ID = NULL
        WHERE User_ID = @ID AND Archived_At IS NULL;`);
    return true;
  });
  return changed ? res.status(204).end() : res.status(404).json({ error: "Account not found." });
}
module.exports = { listUsers, deleteUser };
