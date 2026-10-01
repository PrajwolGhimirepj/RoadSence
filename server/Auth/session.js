const jwt = require("jsonwebtoken");
require("dotenv").config();

const generateSessionToken = (user) => {
  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      role:user.role
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN,
    },
  );
  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      role:user.role
    },
  };
};

module.exports = { generateSessionToken };
