// Validates profile changes and updates only the signed-in account in the active store.
const sql = require("mssql");
const { getPool } = require("../Connection");
const { transaction, assertEmailAvailable, accountTable } = require("./accounts");
// Validate and save the authenticated account's editable profile fields.
async function updateProfile(req, res) {
  const { validateUser } = await import("../../shared/schema.mjs");
  const { value, errors } = validateUser(req.body);
  if (Object.keys(errors).length)
    return res.status(400).json({ error: Object.values(errors)[0], errors });
  if (req.user.Store === "json") {
    const user = await require("./userStore").updateUser(
      req.user.User_ID,
      value,
    );
    return user
      ? res.json(require("./session").publicUser(user))
      : res.status(404).json({ error: "User not found" });
  }
  const pool = await getPool();
  const account = accountTable(req.user.Role);
  const result = await transaction(pool, async (tx) => {
    await assertEmailAvailable(tx, value.Email, req.user);
    return new sql.Request(tx)
    .input("User_ID", sql.Int, req.user.User_ID)
    .input("UserName", sql.NVarChar(100), value.UserName)
    .input("Email", sql.VarChar(254), value.Email)
    .input("Profile_Image", sql.NVarChar(2048), value.Profile_Image)
    .query(`UPDATE dbo.${account.table} SET ${account.name} = @UserName, Email = @Email, Profile_Image = @Profile_Image
      OUTPUT INSERTED.${account.id} AS User_ID, INSERTED.${account.name} AS UserName, INSERTED.Email, INSERTED.Profile_Image, INSERTED.Role
      WHERE ${account.id} = @User_ID AND ${account.active}`);
  });
  if (!result.recordset[0])
    return res.status(404).json({ error: "User not found" });
  return res.json(result.recordset[0]);
}
module.exports = { updateProfile };
