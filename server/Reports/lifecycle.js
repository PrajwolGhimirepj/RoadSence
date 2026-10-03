// Defines visibility and retention periods and deletes expired reports under the shared report-group lock.
const sql = require("mssql");
const { groupTransaction } = require("./groups");

const { SUBMISSION_WINDOW_HOURS } = require("./protection");

const COMMUNITY_REPORT_DAYS = 3;
const RESOLVED_MAP_HOURS = 24;
const REJECTED_REPORT_HOURS = 24;
if (Math.min(REJECTED_REPORT_HOURS, RESOLVED_MAP_HOURS) < SUBMISSION_WINDOW_HOURS) {
  throw new Error("Report retention must cover the submission-count window.");
}
const CLEANUP_INTERVAL_MS = 60_000;

// Delete expired rejected/resolved reports and their dependent records, releasing surviving children.
async function removeExpiredReports(pool) {
  return groupTransaction(pool, async (tx) => {
    const result = await new sql.Request(tx)
      .input("RetentionHours", sql.Int, REJECTED_REPORT_HOURS)
      .input("ResolvedHours", sql.Int, RESOLVED_MAP_HOURS)
      .query(`DECLARE @expired TABLE (Report_ID INT PRIMARY KEY);
        UPDATE dbo.Reports SET Rejection_Detected_At = SYSDATETIMEOFFSET()
          WHERE Status = 'Rejected' AND Reviewed_At IS NULL AND Created_At IS NULL
            AND Rejection_Detected_At IS NULL;
        INSERT INTO @expired SELECT Report_ID FROM dbo.Reports
          WHERE (Status = 'Rejected'
            AND COALESCE(Reviewed_At, Created_At, Rejection_Detected_At) <= DATEADD(HOUR, -@RetentionHours, SYSDATETIMEOFFSET()))
            OR (Status = 'Resolved' AND Resolved_At <= DATEADD(HOUR, -@ResolvedHours, SYSDATETIMEOFFSET()));
        -- Release surviving children and invalidate reviews of changed groups.
        UPDATE master SET Revision = master.Revision + 1
          FROM dbo.Reports master WHERE EXISTS (SELECT 1 FROM dbo.Reports child
            JOIN @expired expired ON expired.Report_ID = child.Report_ID
            WHERE child.Master_Report_ID = master.Report_ID);
        UPDATE dbo.Reports SET Master_Report_ID = NULL, Revision = Revision + 1
          WHERE Master_Report_ID IN (SELECT Report_ID FROM @expired);
        DELETE FROM dbo.Report_Actions WHERE Report_ID IN (SELECT Report_ID FROM @expired);
        DELETE FROM dbo.Reports WHERE Report_ID IN (SELECT Report_ID FROM @expired);
        SELECT COUNT(*) AS Removed FROM @expired;`);
    return result.recordset[0].Removed;
  });
}

// Run cleanup immediately and once per minute without overlapping scheduled runs; return a stop function.
function startReportCleanup(getPool, onError = console.error) {
  let running = false;
  // Perform one cleanup pass and log failures while allowing later scheduled retries.
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await removeExpiredReports(await getPool());
    } catch (error) {
      onError("Report cleanup failed:", error.message);
    } finally {
      running = false;
    }
  };
  void run();
  const timer = setInterval(run, CLEANUP_INTERVAL_MS);
  timer.unref();
  return /* Cancel future scheduled cleanup runs. */ () => clearInterval(timer);
}

module.exports = { COMMUNITY_REPORT_DAYS, RESOLVED_MAP_HOURS, REJECTED_REPORT_HOURS, removeExpiredReports, startReportCleanup };
