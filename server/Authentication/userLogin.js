// Validates login details, checks the selected account type and password, and returns a signed session.
const sql = require("mssql");
const bcrypt = require("bcryptjs");
const { getPool } = require("../Connection");
const { generateSessionToken } = require("./session");
const { isFallback } = require("./storage");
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
  const result = await pool
    .request()
    .input("Email", sql.VarChar(254), email)
    .input("AccountType", sql.VarChar(20), accountType)
    .query(
      `SELECT u.User_ID, u.UserName, u.Email, u.Password, u.Profile_Image, u.Role, u.Permission_Level
       FROM dbo.Users u
       LEFT JOIN dbo.Admin a ON a.User_ID = u.User_ID
       LEFT JOIN dbo.Personnel p ON p.User_ID = u.User_ID
       WHERE u.Email = @Email AND u.Role = @AccountType
         AND (u.Permission_Level = 0 OR a.Permission_Level = u.Permission_Level OR p.Permission_Level = u.Permission_Level)`,
    );
  const user = result.recordset[0];
  if (!user || !(await bcrypt.compare(password, user.Password)))
    return res.status(401).json({ error: "Invalid credentials" });
  return res.json(generateSessionToken(user));
}
module.exports = { loginUser };
