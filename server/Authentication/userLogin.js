// Validates login details, checks the selected account type and password, and returns a signed session.
const sql = require("mssql");
const bcrypt = require("bcryptjs");
const { getPool } = require("../Connection");
const { generateSessionToken } = require("./session");
const { isFallback } = require("./storage");
const { accountTable } = require("./accounts");
// Validate credentials and account type, compare the password hash, and issue a session.
async function loginUser(req, res) {
  const accountType = req.body?.AccountType ?? "citizen";
  if (!["citizen", "personnel", "admin"].includes(accountType))
    return res.status(400).json({ error: "Select a valid account type." });
  const { validateCredentials } = await import("../../shared/credentials.mjs");
  const { email, password, errors } = validateCredentials({
    email: req.body?.Email,
    password: req.body?.Password,
  });
  if (Object.keys(errors).length)
    return res.status(400).json({
      error: Object.values(errors)[0],
      errors: { Email: errors.email, Password: errors.password },
    });
  if (isFallback()) {
    const user = await require("./userStore").findUser("Email", email);
    if (
      accountType !== "citizen" ||
      !user ||
      !(await bcrypt.compare(password, user.Password))
    )
      return res.status(401).json({ error: "Invalid credentials" });
    return res.json(generateSessionToken(user));
  }
  const pool = await getPool();
  const account = accountTable(accountType);
  const result = await pool
    .request()
    .input("Email", sql.VarChar(254), email)
    .query(
      `SELECT ${account.id} AS User_ID, ${account.name} AS UserName, Email, Password_Hash, Profile_Image, Role
       FROM dbo.${account.table} WHERE LOWER(LTRIM(RTRIM(Email))) = @Email AND ${account.active}`,
    );
  const user = result.recordset[0];
  if (!user || !(await bcrypt.compare(password, user.Password_Hash)))
    return res.status(401).json({ error: "Invalid credentials" });
  return res.json(generateSessionToken(user));
}
module.exports = { loginUser };
