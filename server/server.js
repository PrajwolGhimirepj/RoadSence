const express = require("express");
const cors = require("cors");
const { registerUser } = require("./Auth/userRegistration");
const { loginUser } = require("./Auth/userLogin");
const { updateName } = require("./Auth/update");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/api/register", registerUser);
app.post("/api/login", loginUser);
app.post("/api/upload", updateName);

app.post("/register", registerUser);
app.post("/login", loginUser);
app.post("/upload", updateName);

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
