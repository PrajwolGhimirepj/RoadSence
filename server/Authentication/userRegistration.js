const sql = require("mssql");
const bcrypt = require("bcryptjs");
const { poolPromise } = require("../Connection");
const { generateSessionToken } = require("./session");
const { registerUserFallback } = require("./userStore");

async function registerUser(req, res) {
  const { validateCredentials } = await import("../../shared/credentials.mjs");
  const { email, password, errors } = validateCredentials(req.body);

  if (Object.keys(errors).length) {
    return res.status(400).json({ error: Object.values(errors)[0], errors });
  }

  try {
    const pool = await poolPromise;
    const existingUser = await pool
      .request()
      .input("email", sql.VarChar(255), email)
      .query("SELECT TOP 1 id FROM users WHERE email = @email");

    if (existingUser.recordset[0]) {
      return res.status(409).json({ error: "Email already registered" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const result = await pool
      .request()
      .input("email", sql.VarChar(255), email)
      .input("password", sql.VarChar(255), hashedPassword)
      .query(
        "INSERT INTO users (email, password) OUTPUT INSERTED.id, INSERTED.email VALUES (@email, @password)",
      );

    const user = result.recordset[0];

    const sessionData = generateSessionToken(user);
    return res.status(201).json(sessionData);
  } catch (err) {
    console.warn("SQL registration failed, using fallback store:", err.message);

    const fallbackResult = await registerUserFallback(email, password);

    if (fallbackResult.exists) {
      return res.status(409).json({ error: "Email already registered" });
    }

    return res.status(201).json(generateSessionToken(fallbackResult.user));
  }
}

module.exports = { registerUser };
