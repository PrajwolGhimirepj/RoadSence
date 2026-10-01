const sql = require("mssql");
const bcrypt = require("bcryptjs");
const { poolPromise } = require("../Connection");
const { loginUserFallback } = require("./userStore");
const { generateSessionToken } = require("./session");

async function loginUser(req, res) {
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

  try {
    const pool = await poolPromise;
    const result = await pool
      .request()
      .input("email", sql.VarChar(255), email)
      .query(
        "SELECT TOP 1 id, email, password,role FROM users WHERE email = @email",
      );

    const user = result.recordset[0];

    if (!user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const sessionData = generateSessionToken(user);
    return res.status(200).json({
      message: "Login successful",
      user: sessionData.user,
      token: sessionData.token,
    });
  } catch (err) {
    console.warn("SQL login failed, using fallback store:", err.message);

    const fallbackUser = await loginUserFallback(email, password);

    if (!fallbackUser) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const sessionData = generateSessionToken(fallbackUser);
    return res.status(200).json({
      message: "Login successful",
      user: sessionData.user,
      token: sessionData.token,
    });
  }
}

module.exports = { loginUser };
