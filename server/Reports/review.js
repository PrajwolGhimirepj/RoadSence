const sql = require("mssql");
const { getPool } = require("../Connection");
const { reportID } = require("./controller");
const { notifyReporter, mailErrorMessage } = require("../Mail/mailer");

async function pendingReports(req, res) {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT r.*, u.UserName AS Reporter_Name,
      (SELECT COUNT(*) FROM dbo.Reports nearby
       WHERE nearby.Report_ID <> r.Report_ID AND nearby.Status <> 'Rejected'
         AND nearby.Condition_Type = r.Condition_Type
         AND geography::Point(nearby.Latitude, nearby.Longitude, 4326)
           .STDistance(geography::Point(r.Latitude, r.Longitude, 4326)) <= 100) AS Nearby_Count
    FROM dbo.Reports r JOIN dbo.Users u ON u.User_ID = r.User_ID
    WHERE r.Status = 'Pending'
    ORDER BY r.Report_ID ASC`);
  return res.json(result.recordset);
}

async function reviewReport(req, res) {
  const id = reportID(req, res);
  if (id === null) return;
  const { Status, Revision } = req.body || {};
  if (!["Verified", "Rejected"].includes(Status)) {
    return res
      .status(400)
      .json({ error: "Status must be Verified or Rejected." });
  }
  if (!Number.isInteger(Revision) || Revision < 0 || Revision > 2147483647) {
    return res
      .status(400)
      .json({
        error: "A valid report revision is required. Refresh the queue.",
      });
  }
  const pool = await getPool();
  if (Status === "Rejected") {
    const result = await pool
      .request()
      .input("Report_ID", sql.Int, id)
      .input("Revision", sql.Int, Revision).query(`DELETE FROM dbo.Reports
        WHERE Report_ID = @Report_ID AND Status = 'Pending' AND Revision = @Revision`);
    if (!result.rowsAffected[0]) {
      return res
        .status(409)
        .json({
          error:
            "This report was changed, reviewed or deleted. Refresh the queue.",
        });
    }
    return res.status(204).end();
  }
  const result = await pool
    .request()
    .input("Report_ID", sql.Int, id)
    .input("Status", sql.VarChar(10), Status)
    .input("Revision", sql.Int, Revision)
    .input("Reviewer", sql.Int, req.user.User_ID).query(`UPDATE dbo.Reports
      SET Status = @Status, Reviewed_By = @Reviewer,
        Reviewed_At = SWITCHOFFSET(SYSDATETIMEOFFSET(), '+05:45'), Revision = Revision + 1
      OUTPUT INSERTED.Report_ID, INSERTED.User_ID, INSERTED.Latitude, INSERTED.Longitude,
        INSERTED.Description, INSERTED.Severity, INSERTED.Condition_Type, INSERTED.Image_Link,
        INSERTED.Status, INSERTED.Created_At, INSERTED.Reviewed_At, INSERTED.Revision
      WHERE Report_ID = @Report_ID AND Status = 'Pending' AND Revision = @Revision`);
  const report = result.recordset[0];
  if (!report)
    return res
      .status(409)
      .json({
        error:
          "This report was changed, reviewed or deleted. Refresh the queue.",
      });
  // Email is optional and never prevents a committed review from succeeding.
  void notifyReporter(pool, report).catch((error) =>
    console.error(`Report #${report.Report_ID} review email could not be delivered: ${mailErrorMessage(error)}`),
  );
  return res.json(report);
}
module.exports = { pendingReports, reviewReport };
