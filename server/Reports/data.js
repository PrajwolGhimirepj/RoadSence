// Keep normalized conditions behind the existing browser API's Condition_Type string.
const sql = require("mssql");
const { accountTable } = require("../Authentication/accounts");
const CONDITION_TEXT = `(SELECT STRING_AGG(c.Condition_Type, ', ') WITHIN GROUP (ORDER BY
  CASE c.Condition_Type WHEN 'Pothole' THEN 1 WHEN 'Road Block' THEN 2 WHEN 'Flooding' THEN 3
    WHEN 'Land Slide' THEN 4 WHEN 'Construction' THEN 5 ELSE 6 END)
  FROM dbo.Report_Conditions c WHERE c.Report_ID = r.Report_ID)`;
const REPORT_COLUMNS = `r.*, ${CONDITION_TEXT} AS Condition_Type`;
async function setConditions(tx, id, types) {
  await new sql.Request(tx).input("ID", sql.Int, id).input("Types", sql.NVarChar(255), types).query(`
    DELETE FROM dbo.Report_Conditions WHERE Report_ID = @ID;
    INSERT INTO dbo.Report_Conditions(Report_ID, Condition_Type)
      SELECT @ID, LTRIM(RTRIM(value)) FROM STRING_SPLIT(@Types, ',');`);
}
async function recordAction(tx, report, actor, type, previous) {
  if (!["citizen", "personnel"].includes(actor.Role))
    throw Object.assign(new Error("This account cannot change reports."), { status: 403 });
  const account = accountTable(actor.Role);
  const active = (await new sql.Request(tx).input("ID", sql.Int, actor.User_ID)
    .query(`SELECT ${account.id} FROM dbo.${account.table} WHERE ${account.id} = @ID AND ${account.active}`)).recordset[0];
  if (!active) throw Object.assign(new Error("Please log in again."), { status: 401 });
  await new sql.Request(tx).input("Report", sql.Int, report.Report_ID)
    .input("Citizen", sql.Int, actor.Role === "citizen" ? actor.User_ID : null)
    .input("Personnel", sql.Int, actor.Role === "personnel" ? actor.User_ID : null)
    .input("Type", sql.VarChar(12), type).input("Previous", sql.VarChar(10), previous)
    .input("Status", sql.VarChar(10), report.Status)
    .query(`INSERT INTO dbo.Report_Actions
      (Report_ID, Actor_User_ID, Actor_Personnel_ID, Action_Type, Previous_Status, New_Status)
      VALUES (@Report, @Citizen, @Personnel, @Type, @Previous, @Status)`);
}
async function getReport(tx, id) {
  return (await new sql.Request(tx).input("ID", sql.Int, id)
    .query(`SELECT ${REPORT_COLUMNS} FROM dbo.Reports r WHERE r.Report_ID = @ID`)).recordset[0];
}
module.exports = { CONDITION_TEXT, REPORT_COLUMNS, setConditions, recordAction, getReport };
