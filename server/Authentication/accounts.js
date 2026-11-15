// Account identities are (role, ID); IDs from the three independent tables may overlap.
const sql = require("mssql");
const TABLES = Object.freeze({
  citizen: { table: "Users", id: "User_ID", name: "UserName", active: "Deleted_At IS NULL" },
  admin: { table: "Admin", id: "Admin_ID", name: "Name", active: "1 = 1" },
  personnel: { table: "Personnel", id: "Personnel_ID", name: "Name", active: "1 = 1" },
});
function accountTable(role) {
  if (!Object.hasOwn(TABLES, role)) throw new Error("Invalid account type");
  return TABLES[role];
}
const ACCOUNT_LOCK = `DECLARE @accountLock INT;
  EXEC @accountLock = sys.sp_getapplock @Resource = 'roadsense-account-emails',
    @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
  IF @accountLock < 0 THROW 50001, 'Accounts are busy. Please retry.', 1;`;
const ALL_ACCOUNTS = Object.entries(TABLES).map(([role, { table, id, name }]) =>
  `SELECT ${id} AS User_ID, ${name} AS UserName, Email, Password_Hash, Profile_Image,
    '${role}' AS Role, Created_At, ${role === "citizen" ? "Deleted_At" : "CAST(NULL AS DATETIME2) AS Deleted_At"} FROM dbo.${table}`).join(" UNION ALL ");

async function transaction(pool, action) {
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    await new sql.Request(tx).query(ACCOUNT_LOCK);
    const value = await action(tx);
    await tx.commit();
    return value;
  } catch (error) {
    await tx.rollback().catch(() => {});
    throw error;
  }
}
// Call while holding ACCOUNT_LOCK for every account insert or email change.
async function assertEmailAvailable(tx, email, except) {
  const rows = (await new sql.Request(tx).input("Email", sql.VarChar(254), email)
    .query(`SELECT User_ID, Role FROM (${ALL_ACCOUNTS}) a WHERE LOWER(LTRIM(RTRIM(Email))) = @Email`)).recordset;
  if (rows.some((row) => !except || row.Role !== except.Role || row.User_ID !== except.User_ID)) {
    throw Object.assign(new Error("Email already registered."), { status: 409 });
  }
}
async function findAccount(pool, role, id) {
  const account = accountTable(role);
  return (await pool.request().input("ID", sql.Int, id).query(`
    SELECT ${account.id} AS User_ID, ${account.name} AS UserName, Email, Profile_Image, Role
    FROM dbo.${account.table} WHERE ${account.id} = @ID AND ${account.active}`)).recordset[0];
}
async function findActiveAccount(role, id) {
  return findAccount(await require("../Connection").getPool(), role, id);
}
module.exports = { accountTable, ALL_ACCOUNTS, ACCOUNT_LOCK, transaction, assertEmailAvailable, findAccount, findActiveAccount };
