// Checks bearer-token signatures, expiry and account storage before attaching the authenticated user ID.
const jwt = require("jsonwebtoken");
const { isFallback } = require("./storage");


// Validate the bearer token and attach its account ID, or return an authentication error.
function verifyToken(req, res, next) {
  const match = /^Bearer (\S+)$/i.exec(req.headers.authorization || "");
  if (!match) return res.status(401).json({ error: "Please log in." });
  try {
    const decoded = jwt.verify(match[1], process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
    if (!Number.isInteger(decoded.User_ID) || decoded.User_ID < 1)
      throw new Error("Invalid user ID");
    if ((decoded.Store === "json") !== isFallback())
      throw new Error("Account storage changed");
    req.user = {
      User_ID: decoded.User_ID,
      ...(decoded.Store === "json" ? { Store: "json" } : {}),
    };
    next();
  } catch {
    return res
      .status(401)
      .json({ error: "Your session has expired. Please log in again." });
  }
}
module.exports = verifyToken;
