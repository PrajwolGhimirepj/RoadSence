// verifyToken has already checked the active account in its role-specific table.
module.exports = function requireRole(...roles) {
  return (req, res, next) => roles.includes(req.user.Role)
    ? next() : res.status(403).json({ error: "You do not have access to this feature." });
};
