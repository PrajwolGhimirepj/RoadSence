// Protects role-specific routes by checking current SQL roles on every request.
const sql = require("mssql");
const { getPool } = require("../Connection");

// Read privileges from SQL on each request, never from browser state or JWT claims.
module.exports = /* Create middleware that allows only the supplied roles. */ function requireRole(...roles) {
  return /* Check current SQL privileges before passing the request to its handler. */ async (req, res, next) => {
    const pool = await getPool();
    const result = await pool.request().input("User_ID", sql.Int, req.user.User_ID)
      .query(`SELECT Role FROM dbo.Users WHERE User_ID = @User_ID`);
    const user = result.recordset[0];
    if (!user) return res.status(401).json({ error: "Please log in again." });
    if (!roles.includes(user.Role)) return res.status(403).json({ error: "You do not have access to this feature." });
    return next();
  };
};
