// Creates signed login sessions and exposes only public account fields to the browser.
const jwt = require("jsonwebtoken");
// Return profile and role fields that are safe to expose in a session response.
function publicUser(user) {
  return {
    User_ID: user.User_ID,
    UserName: user.UserName,
    Email: user.Email,
    Profile_Image: user.Profile_Image,
    Role: user.Role || "citizen",
    Permission_Level: user.Permission_Level ?? 0,
    ...(user.Account_Store === "json" ? { Account_Store: "json" } : {}),
  };
}
// Sign the account ID and store type with an expiring HS256 token.
function generateSessionToken(user) {
  const token = jwt.sign({ User_ID: user.User_ID, ...(user.Account_Store === "json" ? { Store: "json" } : {}) }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    algorithm: "HS256",
  });
  return { token, user: publicUser(user) };
}
module.exports = { generateSessionToken, publicUser };
