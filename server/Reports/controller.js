const sql = require("mssql");
const { getPool } = require("../Connection");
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
  const mine = Boolean(req.user);
  if (mine) request.input("User_ID", sql.Int, req.user.User_ID);
  const result =
    await request.query(`SELECT Report_ID, User_ID, Latitude, Longitude, Description, Severity, Condition_Type, Image_Link, Status, Created_At, Reviewed_At, Revision
    FROM dbo.Reports ${mine ? "WHERE User_ID = @User_ID" : ""} ORDER BY Report_ID DESC`);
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
  const request = pool
    .request()
    .input("User_ID", sql.Int, req.user.User_ID)
    .input("Latitude", sql.Decimal(9, 6), value.Latitude)
    .input("Longitude", sql.Decimal(9, 6), value.Longitude)
    .input("Description", sql.NVarChar(2000), value.Description)
    .input("Severity", sql.NVarChar(20), value.Severity)
    .input("Condition_Type", sql.NVarChar(50), value.Condition_Type)
    .input("Image_Link", sql.NVarChar(2048), value.Image_Link);
  const output =
    "INSERTED.Report_ID, INSERTED.User_ID, INSERTED.Latitude, INSERTED.Longitude, INSERTED.Description, INSERTED.Severity, INSERTED.Condition_Type, INSERTED.Image_Link, INSERTED.Status, INSERTED.Created_At, INSERTED.Reviewed_At, INSERTED.Revision";
  if (id) request.input("Report_ID", sql.Int, id);
  const result = await request.query(
    id
      ? `UPDATE dbo.Reports SET Latitude = @Latitude, Longitude = @Longitude, Description = @Description,
       Severity = @Severity, Condition_Type = @Condition_Type, Image_Link = @Image_Link,
       Status = 'Pending', Reviewed_At = NULL, Reviewed_By = NULL, Revision = Revision + 1
       OUTPUT ${output} WHERE Report_ID = @Report_ID AND User_ID = @User_ID`
      : `INSERT INTO dbo.Reports (User_ID, Latitude, Longitude, Description, Severity, Condition_Type, Image_Link)
       OUTPUT ${output} VALUES (@User_ID, @Latitude, @Longitude, @Description, @Severity, @Condition_Type, @Image_Link)`,
  );
  if (!result.recordset[0])
    return res
      .status(404)
      .json({ error: "Report not found or you do not own it." });
  return res.status(id ? 200 : 201).json(result.recordset[0]);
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
