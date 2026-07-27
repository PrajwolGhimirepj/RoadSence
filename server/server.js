const express = require("express");
const cors = require("cors");

const { registerUser } = require("./Auth/userRegistration");
const { loginUser } = require("./Auth/userLogin");
const { updateName } = require("./Auth/update");
const userInfo = require("./Auth/UserInfo");
const verifyToken = require("./Auth/verifyToken");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.post("/api/register", registerUser);
app.post("/api/login", loginUser);
app.post("/api/upload", updateName);

// Protected Route
app.get("/api/profile", verifyToken, userInfo);

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
