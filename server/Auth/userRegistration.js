const sql = require("mssql");
const bcrypt = require("bcryptjs");
const { poolPromise } = require("../Connection");
const { generateSessionToken } = require("./session");
const { registerUserFallback } = require("./userStore");

async function registerUser(req, res) {
  const rawEmail = req.body?.email;
  const rawPassword = req.body?.password;
  const email =
    typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  const password = typeof rawPassword === "string" ? rawPassword.trim() : "";

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res
      .status(400)
      .json({ error: "Please enter a valid email address" });
  }

  if (password.length < 8) {
    return res
      .status(400)
      .json({ error: "Password must be at least 8 characters long" });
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
        "INSERT INTO users (email, password) OUTPUT INSERTED.id, INSERTED.email,INSERTED.role VALUES (@email, @password)",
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

    return res.status(201).json({ email: rawEmail });
  }
}

module.exports = { registerUser };
