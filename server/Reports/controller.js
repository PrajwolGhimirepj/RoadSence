// Handles report listing, creation, editing and deletion with visibility, ownership and group consistency checks.
const sql = require("mssql");
const { getPool } = require("../Connection");
const { createProtectedReport } = require("./protection");
const { groupTransaction, attachReport, DETACH_REPORT } = require("./groups");
const { COMMUNITY_REPORT_DAYS } = require("./lifecycle");
// Parse a positive SQL integer ID from the route or respond with a validation error.
function reportID(req, res) {
  const id = Number(req.params.id);
  if (
    !/^\d+$/.test(req.params.id) ||
    !Number.isSafeInteger(id) ||
    id < 1 ||
    id > 2147483647
  ) {
    res.status(400).json({ error: "Invalid report ID" });
    return null;
  }
  return id;
}
// Load map or owner reports according to verified status, community age and current staff access.
async function listReports(req, res) {
  const pool = await getPool();
  const request = pool.request();
  const mine = req.path.replace(/\/$/, "") === "/mine";
  const userID = req.user?.User_ID || null;
  request.input("User_ID", sql.Int, userID);
  request.input("CommunityDays", sql.Int, COMMUNITY_REPORT_DAYS);
  let staff = false;
  if (userID) {
    const account = await request.query(`SELECT u.Role,
      CASE WHEN a.User_ID IS NOT NULL OR p.User_ID IS NOT NULL THEN 1 ELSE 0 END AS StaffMember
      FROM dbo.Users u LEFT JOIN dbo.Admin a ON a.User_ID = u.User_ID
      LEFT JOIN dbo.Personnel p ON p.User_ID = u.User_ID WHERE u.User_ID = @User_ID`);
    if (!account.recordset[0]) return res.status(401).json({ error: "Please log in again." });
    staff = ["admin", "personnel"].includes(account.recordset[0].Role) && Boolean(account.recordset[0].StaffMember);
  }
  const recent = "r.Created_At > DATEADD(DAY, -@CommunityDays, SYSDATETIMEOFFSET())";
  const visibility = mine ? `AND r.User_ID = @User_ID ${staff ? "" : `AND (r.Status <> 'Pending' OR ${recent})`}`
    : !userID ? "AND r.Status = 'Verified'"
    : staff ? "" : `AND (r.Status = 'Verified' OR (r.Status = 'Pending' AND ${recent}))`;
  const result = await request.query(`SELECT r.Report_ID, r.User_ID, r.Latitude, r.Longitude,
      r.Description, r.Severity, r.Condition_Type, r.Image_Link, r.Status, r.Created_At, r.Reviewed_At, r.Revision, r.Master_Report_ID,
      CASE WHEN r.User_ID = @User_ID OR EXISTS (SELECT 1 FROM dbo.Reports d
        WHERE d.Master_Report_ID = r.Report_ID AND d.User_ID = @User_ID) THEN 1 ELSE 0 END AS Is_Mine,
      (SELECT COUNT(DISTINCT nearby.User_ID) FROM dbo.Reports nearby
        WHERE nearby.Report_ID = COALESCE(r.Master_Report_ID, r.Report_ID)
          OR nearby.Master_Report_ID = COALESCE(r.Master_Report_ID, r.Report_ID)) AS Reporter_Count
    FROM dbo.Reports r WHERE ${mine ? "1 = 1" : "r.Status <> 'Rejected' AND r.Master_Report_ID IS NULL"} ${visibility} ORDER BY r.Report_ID DESC`);
  return res.json(result.recordset);
}
// Validate report fields, then create or update an owned report using group and submission protections.
async function saveReport(req, res) {
  const id = req.params.id === undefined ? null : reportID(req, res);
  if (req.params.id !== undefined && id === null) return;
  const { validateReport } = await import("../../shared/schema.mjs");
  const { value, errors } = validateReport(req.body);
  if (Object.keys(errors).length)
    return res.status(400).json({ error: Object.values(errors)[0], errors });
  const pool = await getPool();
  // Bind validated report fields as typed SQL parameters for an insert or update.
  const bindReport = (request) => request
    .input("User_ID", sql.Int, req.user.User_ID)
    .input("Latitude", sql.Decimal(9, 6), value.Latitude)
    .input("Longitude", sql.Decimal(9, 6), value.Longitude)
    .input("Description", sql.NVarChar(2000), value.Description)
    .input("Severity", sql.NVarChar(20), value.Severity)
    .input("Condition_Type", sql.NVarChar(255), value.Condition_Type)
    .input("Image_Link", sql.NVarChar(2048), value.Image_Link);
  const output =
    "INSERTED.Report_ID, INSERTED.User_ID, INSERTED.Latitude, INSERTED.Longitude, INSERTED.Description, INSERTED.Severity, INSERTED.Condition_Type, INSERTED.Image_Link, INSERTED.Status, INSERTED.Created_At, INSERTED.Reviewed_At, INSERTED.Revision, INSERTED.Master_Report_ID";
  if (!id) {
    return createProtectedReport(pool, req, res, /* Insert validated fields and attach the new report to any matching group. */ async (request) => {
      const result = await bindReport(request).query(`INSERT INTO dbo.Reports
        (User_ID, Latitude, Longitude, Description, Severity, Condition_Type, Image_Link)
        OUTPUT ${output} VALUES (@User_ID, @Latitude, @Longitude, @Description, @Severity, @Condition_Type, @Image_Link)`);
      return attachReport(request, result.recordset[0]);
    });
  }
  const saved = await groupTransaction(pool, /* Check ownership, detach old links and save the edited report for review. */ async (tx) => {
    const request = bindReport(new sql.Request(tx)).input("Report_ID", sql.Int, id);
    const owned = await request.query("SELECT Report_ID FROM dbo.Reports WHERE Report_ID = @Report_ID AND User_ID = @User_ID");
    if (!owned.recordset[0]) return null;
    await request.query(DETACH_REPORT);
    const result = await request.query(
    `UPDATE dbo.Reports SET Latitude = @Latitude, Longitude = @Longitude, Description = @Description,
       Severity = @Severity, Condition_Type = @Condition_Type, Image_Link = @Image_Link,
       Status = 'Pending', Reviewed_At = NULL, Reviewed_By = NULL, Revision = Revision + 1
       OUTPUT ${output} WHERE Report_ID = @Report_ID AND User_ID = @User_ID`,
  );
    return attachReport(request, result.recordset[0]);
  });
  if (!saved)
    return res
      .status(404)
      .json({ error: "Report not found or you do not own it." });
  return res.json(saved);
}
// Check report ownership, detach affected group links and delete the report in one transaction.
async function deleteReport(req, res) {
  const id = reportID(req, res);
  if (id === null) return;
  const pool = await getPool();
  const deleted = await groupTransaction(pool, /* Check ownership and remove the report after releasing its group links. */ async (tx) => {
    const request = new sql.Request(tx)
    .input("Report_ID", sql.Int, id)
    .input("User_ID", sql.Int, req.user.User_ID);
    const owned = await request.query("SELECT Report_ID FROM dbo.Reports WHERE Report_ID = @Report_ID AND User_ID = @User_ID");
    if (!owned.recordset[0]) return false;
    await request.query(DETACH_REPORT);
    await request.query(
      "DELETE FROM dbo.Reports WHERE Report_ID = @Report_ID AND User_ID = @User_ID",
    );
    return true;
  });
  if (!deleted)
    return res
      .status(404)
      .json({ error: "Report not found or you do not own it." });
  return res.status(204).end();
}
module.exports = { listReports, saveReport, deleteReport, reportID };
