// Builds the staff review queue and applies revision-checked decisions to report groups, then notifies owners.
const sql = require("mssql");
const { getPool } = require("../Connection");
const { reportID } = require("./controller");
const { groupTransaction } = require("./groups");
const { notifyReporter, mailErrorMessage } = require("../Mail/mailer");

// Return original reports at the requested status with their linked evidence.
async function reportQueue(req, res, status) {
  const pool = await getPool();
  const rows = (await pool.request().input("Status", sql.VarChar(10), status).query(`SELECT r.*, u.UserName AS Reporter_Name
    FROM dbo.Reports r JOIN dbo.Users u ON u.User_ID = r.User_ID
    WHERE r.Status = @Status ORDER BY r.Report_ID`)).recordset;
  return res.json(rows.filter(/* Keep original reports as review queue entries. */ (r) => !r.Master_Report_ID).map(/* Attach matching duplicates and their count to this queue entry. */ (r) => {
    const duplicates = rows.filter(/* Find duplicates linked to this original report. */ (d) => d.Master_Report_ID === r.Report_ID);
    return { ...r, Duplicate_Count: duplicates.length, Duplicates: duplicates };
  }));
}

const pendingReports = (req, res) => reportQueue(req, res, "Pending");
const verifiedReports = (req, res) => reportQueue(req, res, "Verified");

// Check the group revision, save a staff decision for all members and schedule owner notifications.
async function reviewReport(req, res) {
  const id = reportID(req, res);
  if (id === null) return;
  const { Status, Revision } = req.body || {};
  if (!["Verified", "Rejected", "Resolved"].includes(Status))
    return res.status(400).json({ error: "Status must be Verified, Rejected or Resolved." });
  if (!Number.isInteger(Revision) || Revision < 0 || Revision > 2147483647)
    return res.status(400).json({ error: "A valid report revision is required. Refresh the queue." });
  const pool = await getPool();
  const reviewed = await groupTransaction(pool, /* Apply the decision only if the original still has the expected status and revision. */ async (tx) => {
    const request = new sql.Request(tx).input("Report_ID", sql.Int, id)
      .input("Revision", sql.Int, Revision).input("Status", sql.VarChar(10), Status)
      .input("ExpectedStatus", sql.VarChar(10), Status === "Resolved" ? "Verified" : "Pending")
      .input("Reviewer", sql.Int, req.user.User_ID);
    const current = await request.query(`SELECT Report_ID FROM dbo.Reports
      WHERE Report_ID = @Report_ID AND Master_Report_ID IS NULL
        AND Status = @ExpectedStatus AND Revision = @Revision`);
    if (!current.recordset[0]) return null;
    return (await request.query(`UPDATE dbo.Reports
      SET Status = @Status,
        Reviewed_By = CASE WHEN @Status = 'Resolved' THEN Reviewed_By ELSE @Reviewer END,
        Reviewed_At = CASE WHEN @Status = 'Resolved' THEN Reviewed_At ELSE SWITCHOFFSET(SYSDATETIMEOFFSET(), '+05:45') END,
        Resolved_At = CASE WHEN @Status = 'Resolved' THEN SWITCHOFFSET(SYSDATETIMEOFFSET(), '+05:45') ELSE NULL END,
        Revision = Revision + 1
      OUTPUT INSERTED.* WHERE Report_ID = @Report_ID OR Master_Report_ID = @Report_ID`)).recordset;
  });
  if (!reviewed) return res.status(409).json({ error: "This report group was changed, reviewed or deleted. Refresh the queue." });
  for (const report of reviewed) {
    void notifyReporter(pool, report).catch(/* Log a safe mail error without undoing the saved review. */ (error) =>
      console.error(`Report #${report.Report_ID} review email could not be delivered: ${mailErrorMessage(error)}`));
  }
  return res.json({ ...reviewed.find(/* Select the reviewed original for the response. */ (r) => r.Report_ID === id), Reviewed_Report_IDs: reviewed.map(/* Collect every report ID covered by the review. */ (r) => r.Report_ID) });
}
module.exports = { pendingReports, verifiedReports, reviewReport };
