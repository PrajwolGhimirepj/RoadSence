const sql = require("mssql");
const { getPool } = require("../Connection");
const { createProtectedReport } = require("./protection");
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
async function listReports(req, res) {
  const pool = await getPool();
  const request = pool.request();
  const mine = req.path.replace(/\/$/, "") === "/mine";
  const userID = req.user?.User_ID || null;
  request.input("User_ID", sql.Int, userID);
  let staff = false;
  if (userID) {
    const account = await request.query(`SELECT u.Role,
      CASE WHEN a.User_ID IS NOT NULL OR p.User_ID IS NOT NULL THEN 1 ELSE 0 END AS StaffMember
      FROM dbo.Users u LEFT JOIN dbo.Admin a ON a.User_ID = u.User_ID
      LEFT JOIN dbo.Personnel p ON p.User_ID = u.User_ID WHERE u.User_ID = @User_ID`);
    if (!account.recordset[0]) return res.status(401).json({ error: "Please log in again." });
    staff = ["admin", "personnel"].includes(account.recordset[0].Role) && Boolean(account.recordset[0].StaffMember);
  }
  const visibility = mine ? "AND r.User_ID = @User_ID" : staff ? "" : userID
    ? "AND (r.Status = 'Verified' OR r.User_ID = @User_ID OR r.Created_At > DATEADD(HOUR, -48, SYSUTCDATETIME()))"
    : "AND r.Status = 'Verified'";
  const result = await request.query(`SELECT r.Report_ID, r.User_ID, r.Latitude, r.Longitude,
      r.Description, r.Severity, r.Condition_Type, r.Image_Link, r.Status, r.Created_At, r.Reviewed_At, r.Revision,
      CASE WHEN r.User_ID = @User_ID THEN 1 ELSE 0 END AS Is_Mine,
      (SELECT COUNT(DISTINCT nearby.User_ID) FROM dbo.Reports nearby
        WHERE nearby.Status <> 'Rejected' AND nearby.Condition_Type = r.Condition_Type
          AND geography::Point(nearby.Latitude, nearby.Longitude, 4326)
            .STDistance(geography::Point(r.Latitude, r.Longitude, 4326)) <= 100
          AND (nearby.Report_ID = r.Report_ID OR nearby.Status = 'Verified' OR nearby.User_ID = @User_ID
            OR nearby.Created_At > DATEADD(HOUR, -48, SYSUTCDATETIME()))) AS Reporter_Count
    FROM dbo.Reports r WHERE r.Status <> 'Rejected' ${visibility} ORDER BY r.Report_ID DESC`);
  return res.json(result.recordset);
}
async function saveReport(req, res) {
  const id = req.params.id === undefined ? null : reportID(req, res);
  if (req.params.id !== undefined && id === null) return;
  const { validateReport } = await import("../../shared/schema.mjs");
  const { value, errors } = validateReport(req.body);
  if (Object.keys(errors).length)
    return res.status(400).json({ error: Object.values(errors)[0], errors });
  const pool = await getPool();
  const bindReport = (request) => request
    .input("User_ID", sql.Int, req.user.User_ID)
    .input("Latitude", sql.Decimal(9, 6), value.Latitude)
    .input("Longitude", sql.Decimal(9, 6), value.Longitude)
    .input("Description", sql.NVarChar(2000), value.Description)
    .input("Severity", sql.NVarChar(20), value.Severity)
    .input("Condition_Type", sql.NVarChar(50), value.Condition_Type)
    .input("Image_Link", sql.NVarChar(2048), value.Image_Link);
  const output =
    "INSERTED.Report_ID, INSERTED.User_ID, INSERTED.Latitude, INSERTED.Longitude, INSERTED.Description, INSERTED.Severity, INSERTED.Condition_Type, INSERTED.Image_Link, INSERTED.Status, INSERTED.Created_At, INSERTED.Reviewed_At, INSERTED.Revision";
  if (!id) {
    return createProtectedReport(pool, req, res, async (request) => {
      const result = await bindReport(request).query(`INSERT INTO dbo.Reports
        (User_ID, Latitude, Longitude, Description, Severity, Condition_Type, Image_Link)
        OUTPUT ${output} VALUES (@User_ID, @Latitude, @Longitude, @Description, @Severity, @Condition_Type, @Image_Link)`);
      return result.recordset[0];
    });
  }
  const request = bindReport(pool.request()).input("Report_ID", sql.Int, id);
  const result = await request.query(
    `UPDATE dbo.Reports SET Latitude = @Latitude, Longitude = @Longitude, Description = @Description,
       Severity = @Severity, Condition_Type = @Condition_Type, Image_Link = @Image_Link,
       Status = 'Pending', Reviewed_At = NULL, Reviewed_By = NULL, Revision = Revision + 1
       OUTPUT ${output} WHERE Report_ID = @Report_ID AND User_ID = @User_ID`,
  );
  if (!result.recordset[0])
    return res
      .status(404)
      .json({ error: "Report not found or you do not own it." });
  return res.json(result.recordset[0]);
}
async function deleteReport(req, res) {
  const id = reportID(req, res);
  if (id === null) return;
  const pool = await getPool();
  const result = await pool
    .request()
    .input("Report_ID", sql.Int, id)
    .input("User_ID", sql.Int, req.user.User_ID)
    .query(
      "DELETE FROM dbo.Reports WHERE Report_ID = @Report_ID AND User_ID = @User_ID",
    );
  if (!result.rowsAffected[0])
    return res
      .status(404)
      .json({ error: "Report not found or you do not own it." });
  return res.status(204).end();
}
module.exports = { listReports, saveReport, deleteReport, reportID };
