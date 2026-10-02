const sql = require("mssql");
const { getPool } = require("../Connection");
async function userInfo(req, res) {
  if (req.user.Store === "json") {
    const user = await require("./userStore").findUser("User_ID", req.user.User_ID);
    return user ? res.json(require("./session").publicUser(user)) : res.status(404).json({ error: "User not found" });
  }
  const pool = await getPool();
  const result = await pool
    .request()
    .input("User_ID", sql.Int, req.user.User_ID)
    .query(
      "SELECT User_ID, UserName, Email, Profile_Image, Role, Permission_Level FROM dbo.Users WHERE User_ID = @User_ID",
    );
  if (!result.recordset[0])
    return res.status(404).json({ error: "User not found" });
  return res.json(result.recordset[0]);
}
module.exports = userInfo;
