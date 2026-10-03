// History remains available to staff and the report owner, including archived reports.
const sql = require("mssql");
const { getPool } = require("../Connection");
const { reportID } = require("./controller");
async function reportHistory(req, res) {
  const id = reportID(req, res);
  if (id === null) return;
  const request = (await getPool()).request().input("ID", sql.Int, id);
  const report = (await request.query("SELECT User_ID FROM dbo.Reports WHERE Report_ID = @ID")).recordset[0];
  if (!report || (req.user.Role === "citizen" && report.User_ID !== req.user.User_ID))
    return res.status(404).json({ error: "Report not found." });
  return res.json((await request.query(`SELECT a.Action_ID, a.Report_ID, a.Action_Type,
    a.Previous_Status, a.New_Status, a.Created_At,
    CASE WHEN a.Action_Type IN ('Verify', 'Reject', 'Resolve') THEN 'personnel' ELSE 'citizen' END AS Actor_Role,
    CASE WHEN u.Deleted_At IS NOT NULL THEN 'Deleted account'
      ELSE COALESCE(u.UserName, p.Name, 'Deleted account') END AS Actor_Name
    FROM dbo.Report_Actions a
      LEFT JOIN dbo.Users u ON u.User_ID = a.Actor_User_ID
      LEFT JOIN dbo.Personnel p ON p.Personnel_ID = a.Actor_Personnel_ID
    WHERE a.Report_ID = @ID ORDER BY a.Action_ID DESC`)).recordset);
}
module.exports = { reportHistory };
