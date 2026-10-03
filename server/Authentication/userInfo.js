// Reads the signed-in account from SQL or JSON and returns its public profile.
const { findAccount } = require("./accounts");
const { getPool } = require("../Connection");
// Fetch the authenticated account and return public profile fields or a missing-user response.
async function userInfo(req, res) {
  if (req.user.Store === "json") {
    const user = await require("./userStore").findUser(
      "User_ID",
      req.user.User_ID,
    );
    return user
      ? res.json(require("./session").publicUser(user))
      : res.status(404).json({ error: "User not found" });
  }
  const pool = await getPool();
  const account = await findAccount(pool, req.user.Role, req.user.User_ID);
  return account ? res.json(account) : res.status(404).json({ error: "User not found" });
}
module.exports = userInfo;
