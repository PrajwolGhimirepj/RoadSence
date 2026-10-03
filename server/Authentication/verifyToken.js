// Checks bearer-token signatures, expiry and account storage before attaching the authenticated user ID.
const jwt = require("jsonwebtoken");
const { isFallback } = require("./storage");
const accounts = require("./accounts");


// Validate the bearer token and attach its account ID, or return an authentication error.
async function verifyToken(req, res, next) {
  const match = /^Bearer (\S+)$/i.exec(req.headers.authorization || "");
  if (!match) return res.status(401).json({ error: "Please log in." });
  try {
    const decoded = jwt.verify(match[1], process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
    if (decoded.Version !== 2 || !Number.isInteger(decoded.Account_ID) || decoded.Account_ID < 1 || decoded.Account_ID > 2147483647 || !["citizen", "admin", "personnel"].includes(decoded.Account_Type))
      throw new Error("Invalid user ID");
    if ((decoded.Store === "json") !== isFallback())
      throw new Error("Account storage changed");
    req.user = {
      User_ID: decoded.Account_ID,
      Role: decoded.Account_Type,
      ...(decoded.Store === "json" ? { Store: "json" } : {}),
    };

  } catch {
    return res
      .status(401)
      .json({ error: "Your session has expired. Please log in again." });
  }
  if (req.user.Store === "json") {
    if (req.user.Role !== "citizen" || !await require("./userStore").findUser("User_ID", req.user.User_ID))
      return res.status(401).json({ error: "Please log in again." });
  } else {
    const account = await accounts.findActiveAccount(req.user.Role, req.user.User_ID);
    if (!account) return res.status(401).json({ error: "Please log in again." });
  }
  return next();
}
module.exports = verifyToken;
