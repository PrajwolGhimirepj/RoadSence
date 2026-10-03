// Protects role-specific routes by checking current SQL roles and staff membership on every request.
const sql = require("mssql");
const { getPool } = require("../Connection");

// Read privileges from SQL on each request, never from browser state or JWT claims.
module.exports = /* Create middleware that allows only the supplied roles with valid database membership. */ function requireRole(...roles) {
  return /* Check current SQL privileges before passing the request to its handler. */ async (req, res, next) => {
    const pool = await getPool();
    const result = await pool.request().input("User_ID", sql.Int, req.user.User_ID)
      .query(`SELECT u.Role, u.Permission_Level,
        CASE WHEN u.Permission_Level = a.Permission_Level OR u.Permission_Level = p.Permission_Level THEN 1 ELSE 0 END AS StaffMember
        FROM dbo.Users u
        LEFT JOIN dbo.Admin a ON a.User_ID = u.User_ID
        LEFT JOIN dbo.Personnel p ON p.User_ID = u.User_ID
        WHERE u.User_ID = @User_ID`);
    const user = result.recordset[0];
    if (!user) return res.status(401).json({ error: "Please log in again." });
    if (!roles.includes(user.Role) || (user.Role !== "citizen" && !user.StaffMember)) return res.status(403).json({ error: "You do not have access to this feature." });
    return next();
  };
};
