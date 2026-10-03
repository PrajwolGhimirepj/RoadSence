// Handles report listing, creation, editing and deletion with visibility, ownership and group consistency checks.
const sql = require("mssql");
const { getPool } = require("../Connection");
const { createProtectedReport } = require("./protection");
const { groupTransaction, attachReport, DETACH_REPORT } = require("./groups");
const { COMMUNITY_REPORT_DAYS, RESOLVED_MAP_HOURS } = require("./lifecycle");
const { REPORT_COLUMNS, setConditions, recordAction } = require("./data");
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
// Load active reports with role-aware ownership; staff IDs never match citizen ownership.
async function listReports(req, res) {
  const pool = await getPool();
  const mine = req.path.replace(/\/$/, "") === "/mine";
  const staff = ["admin", "personnel"].includes(req.user?.Role);
  const userID = req.user?.Role === "citizen" ? req.user.User_ID : null;
  const request = pool.request().input("User_ID", sql.Int, userID)
    .input("CommunityDays", sql.Int, COMMUNITY_REPORT_DAYS).input("ResolvedHours", sql.Int, RESOLVED_MAP_HOURS);
  const recent = "r.Created_At > DATEADD(DAY, -@CommunityDays, SYSDATETIMEOFFSET())";
  const resolved = "(r.Status = 'Resolved' AND r.Resolved_At > DATEADD(HOUR, -@ResolvedHours, SYSDATETIMEOFFSET()))";
  const visibility = mine ? `AND r.User_ID = @User_ID AND (r.Status <> 'Pending' OR ${recent})`
    : staff ? `AND (r.Status <> 'Resolved' OR ${resolved})`
    : !userID ? `AND (r.Status = 'Verified' OR ${resolved})`
    : `AND (r.Status = 'Verified' OR ${resolved} OR (r.Status = 'Pending' AND ${recent}))`;
  const result = await request.query(`SELECT ${REPORT_COLUMNS},
      CASE WHEN r.User_ID = @User_ID OR EXISTS (SELECT 1 FROM dbo.Reports d
        WHERE d.Master_Report_ID = r.Report_ID AND d.User_ID = @User_ID AND d.Archived_At IS NULL) THEN 1 ELSE 0 END AS Is_Mine,
      (SELECT COUNT(DISTINCT nearby.User_ID) FROM dbo.Reports nearby
        WHERE nearby.Archived_At IS NULL AND (nearby.Report_ID = COALESCE(r.Master_Report_ID, r.Report_ID)
          OR nearby.Master_Report_ID = COALESCE(r.Master_Report_ID, r.Report_ID))) AS Reporter_Count
    FROM dbo.Reports r WHERE r.Archived_At IS NULL
      ${mine ? "" : "AND r.Status <> 'Rejected' AND r.Master_Report_ID IS NULL"} ${visibility} ORDER BY r.Report_ID DESC`);
  return res.json(result.recordset);
}
async function saveReport(req, res) {
  const id = req.params.id === undefined ? null : reportID(req, res);
  if (req.params.id !== undefined && id === null) return;
  const { validateReport } = await import("../../shared/schema.mjs");
  const { value, errors } = validateReport(req.body);
  if (Object.keys(errors).length) return res.status(400).json({ error: Object.values(errors)[0], errors });
  const pool = await getPool();
  const bind = (tx) => new sql.Request(tx).input("User_ID", sql.Int, req.user.User_ID)
    .input("Latitude", sql.Decimal(9, 6), value.Latitude).input("Longitude", sql.Decimal(9, 6), value.Longitude)
    .input("Description", sql.NVarChar(2000), value.Description).input("Severity", sql.NVarChar(20), value.Severity)
    .input("Image_Link", sql.NVarChar(2048), value.Image_Link);
  if (!id) return createProtectedReport(pool, req, res, async (tx) => {
    const row = (await bind(tx).query(`INSERT INTO dbo.Reports
      (User_ID, Latitude, Longitude, Description, Severity, Image_Link)
      OUTPUT INSERTED.* VALUES (@User_ID, @Latitude, @Longitude, @Description, @Severity, @Image_Link)`)).recordset[0];
    await setConditions(tx, row.Report_ID, value.Condition_Type);
    await recordAction(tx, row, req.user, "Submit", null);
    return attachReport(tx, { ...row, Condition_Type: value.Condition_Type }, req.user);
  });
  const saved = await groupTransaction(pool, async (tx) => {
    const request = bind(tx).input("Report_ID", sql.Int, id);
    const previous = (await request.query(`SELECT Status FROM dbo.Reports
      WHERE Report_ID = @Report_ID AND User_ID = @User_ID AND Archived_At IS NULL`)).recordset[0];
    if (!previous) return null;
    await request.query(DETACH_REPORT);
    const row = (await request.query(`UPDATE dbo.Reports SET Latitude = @Latitude, Longitude = @Longitude,
      Description = @Description, Severity = @Severity, Image_Link = @Image_Link,
      Status = 'Pending', Reviewed_At = NULL, Resolved_At = NULL, Rejection_Detected_At = NULL, Revision = Revision + 1
      OUTPUT INSERTED.* WHERE Report_ID = @Report_ID AND User_ID = @User_ID`)).recordset[0];
    await setConditions(tx, id, value.Condition_Type);
    await recordAction(tx, row, req.user, previous.Status === "Pending" ? "Edit" : "Reopen", previous.Status);
    return attachReport(tx, { ...row, Condition_Type: value.Condition_Type }, req.user);
  });
  return saved ? res.json(saved) : res.status(404).json({ error: "Report not found or you do not own it." });
}
module.exports = { listReports, saveReport, reportID };
