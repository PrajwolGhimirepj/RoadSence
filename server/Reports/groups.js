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

// Bound parameters: Latitude, Longitude, Condition_Type; optional Report_ID.
const FIND_MASTER = `SELECT TOP (1) r.Report_ID FROM dbo.Reports r
  WHERE r.Master_Report_ID IS NULL AND r.Status IN ('Pending', 'Verified')
    AND r.Report_ID <> @Exclude_ID
    AND geography::Point(r.Latitude, r.Longitude, 4326)
      .STDistance(geography::Point(@Latitude, @Longitude, 4326)) <= 100
    AND EXISTS (SELECT 1 FROM STRING_SPLIT(r.Condition_Type, ',') existing
      JOIN STRING_SPLIT(@Condition_Type, ',') incoming
        ON LTRIM(RTRIM(existing.value)) = LTRIM(RTRIM(incoming.value)))
  ORDER BY r.Report_ID`;

// Link a report to a nearby matching original and reopen that group for personnel review.
async function attachReport(request, report) {
  const master = (await request.input("Exclude_ID", sql.Int, report.Report_ID).query(FIND_MASTER)).recordset[0];
  if (!master) return report;
  request.input("Master_ID", sql.Int, master.Report_ID).input("New_ID", sql.Int, report.Report_ID);
  await request.query(`UPDATE dbo.Reports SET Master_Report_ID = @Master_ID WHERE Report_ID = @New_ID;
    UPDATE dbo.Reports SET Revision = Revision + 1 WHERE Report_ID = @Master_ID;
    -- New evidence reopens the whole group for review, including a verified original.
    UPDATE dbo.Reports SET Status = 'Pending', Reviewed_At = NULL, Reviewed_By = NULL, Resolved_At = NULL
      WHERE Report_ID = @Master_ID OR Master_Report_ID = @Master_ID;`);
  return { ...report, Master_Report_ID: master.Report_ID };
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
