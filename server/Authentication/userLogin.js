const sql = require("mssql");
const bcrypt = require("bcryptjs");
const { getPool } = require("../Connection");
const { generateSessionToken } = require("./session");
async function loginUser(req, res) {
  const { validateCredentials } = await import("../../shared/credentials.mjs");
  const { email, password, errors } = validateCredentials({
    email: req.body?.Email,
    password: req.body?.Password,
  });
  if (Object.keys(errors).length)
    return res
      .status(400)
      .json({
        error: Object.values(errors)[0],
        errors: { Email: errors.email, Password: errors.password },
      });
  const pool = await getPool();
  const result = await pool
    .request()
    .input("Email", sql.VarChar(254), email)
    .query(
      "SELECT User_ID, UserName, Email, Password, Profile_Image FROM dbo.Users WHERE Email = @Email",
    );
  const user = result.recordset[0];
  if (!user || !(await bcrypt.compare(password, user.Password)))
    return res.status(401).json({ error: "Invalid credentials" });
  return res.json(generateSessionToken(user));
}
module.exports = { loginUser };
