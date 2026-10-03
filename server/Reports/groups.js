// Groups nearby reports with matching conditions and serializes membership changes using a SQL application lock.
const sql = require("mssql");

// All group membership changes and reviews share this transaction-owned lock.
const GROUP_LOCK = `DECLARE @groupLock INT;
  EXEC @groupLock = sys.sp_getapplock @Resource = 'roadsence-report-groups',
    @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
  IF @groupLock < 0 THROW 50001, 'Report groups are busy. Please retry.', 1;`;

// Run a report-group change while holding the shared transaction-owned SQL application lock.
async function groupTransaction(pool, action) {
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    await new sql.Request(tx).query(GROUP_LOCK);
    const result = await action(tx);
    await tx.commit();
    return result;
  } catch (error) {
    await tx.rollback().catch(/* Preserve the original error if rollback also fails. */ () => {});
    throw error;
  }
}

// Only active pending/verified originals sharing a normalized condition can receive evidence.
async function attachReport(tx, report, actor) {
  const { REPORT_COLUMNS, recordAction, getReport } = require("./data");
  const request = new sql.Request(tx).input("ID", sql.Int, report.Report_ID)
    .input("Latitude", sql.Decimal(9, 6), report.Latitude).input("Longitude", sql.Decimal(9, 6), report.Longitude);
  const master = (await request.query(`SELECT TOP (1) r.Report_ID FROM dbo.Reports r
    WHERE r.Master_Report_ID IS NULL AND r.Archived_At IS NULL AND r.Status IN ('Pending', 'Verified')
      AND r.Report_ID <> @ID
      AND geography::Point(r.Latitude, r.Longitude, 4326)
        .STDistance(geography::Point(@Latitude, @Longitude, 4326)) <= 100
      AND EXISTS (SELECT 1 FROM dbo.Report_Conditions existing JOIN dbo.Report_Conditions incoming
        ON incoming.Condition_Type = existing.Condition_Type
        WHERE existing.Report_ID = r.Report_ID AND incoming.Report_ID = @ID)
    ORDER BY r.Report_ID`)).recordset[0];
  if (!master) return report;
  request.input("Master", sql.Int, master.Report_ID);
  const previous = (await request.query(`SELECT ${REPORT_COLUMNS} FROM dbo.Reports r
    WHERE (r.Report_ID = @Master OR r.Master_Report_ID = @Master) AND r.Archived_At IS NULL`)).recordset;
  await request.query(`UPDATE dbo.Reports SET Master_Report_ID = @Master WHERE Report_ID = @ID;
    UPDATE dbo.Reports SET Revision = Revision + 1 WHERE Report_ID = @Master;
    UPDATE dbo.Reports SET Status = 'Pending', Reviewed_At = NULL, Resolved_At = NULL, Rejection_Detected_At = NULL
      WHERE (Report_ID = @Master OR Master_Report_ID = @Master) AND Archived_At IS NULL;`);
  for (const row of previous) {
    if (row.Status !== "Pending") await recordAction(tx, { ...row, Status: "Pending" }, actor, "Reopen", row.Status);
  }
  return getReport(tx, report.Report_ID);
}

// Before editing/deleting an original, release its children as independent reports.
// Before changing a duplicate, invalidate any review based on the old membership.
const DETACH_REPORT = `UPDATE master SET Revision = master.Revision + 1
    FROM dbo.Reports master JOIN dbo.Reports child ON child.Master_Report_ID = master.Report_ID
    WHERE child.Report_ID = @Report_ID;
  UPDATE dbo.Reports SET Master_Report_ID = NULL, Revision = Revision + 1
    WHERE Master_Report_ID = @Report_ID;
  UPDATE dbo.Reports SET Master_Report_ID = NULL WHERE Report_ID = @Report_ID;`;

module.exports = { GROUP_LOCK, groupTransaction, attachReport, DETACH_REPORT };
