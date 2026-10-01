const sql = require("mssql");
const bcrypt = require("bcryptjs");
const { getPool } = require("../Connection");
const { generateSessionToken } = require("./session");
async function registerUser(req, res) {
  const { validateUser } = await import("../../shared/schema.mjs");
  const { value, errors } = validateUser(req.body, { registration: true });
  if (Object.keys(errors).length)
    return res.status(400).json({ error: Object.values(errors)[0], errors });
  const pool = await getPool();
  const password = await bcrypt.hash(value.Password, 10);
  const result = await pool
    .request()
    .input("UserName", sql.NVarChar(100), value.UserName)
    .input("Email", sql.VarChar(254), value.Email)
    .input("Password", sql.VarChar(255), password)
    .input("Profile_Image", sql.NVarChar(2048), value.Profile_Image)
    .query(`INSERT INTO dbo.Users (UserName, Email, Password, Profile_Image)
      OUTPUT INSERTED.User_ID, INSERTED.UserName, INSERTED.Email, INSERTED.Profile_Image, INSERTED.Role, INSERTED.Permission_Level
      VALUES (@UserName, @Email, @Password, @Profile_Image)`);
  return res.status(201).json(generateSessionToken(result.recordset[0]));
}
module.exports = { registerUser };
