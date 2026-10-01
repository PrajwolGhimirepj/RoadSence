const express = require("express");
const cors = require("cors");

const { registerUser } = require("./Auth/userRegistration");
const { loginUser } = require("./Auth/userLogin");
const { updateName } = require("./Auth/update");
const userInfo = require("./Auth/userInfo");
const verifyToken = require("./Auth/verifyToken");
const requireRole = require("./Auth/requireRole");
const { getUsers, deleteUser } = require("./Admin/users");
const {
  createReport,
  getReports,
  getMyReports,
  getPublicReports,
  getPendingReports,
  updateStatus,
} = require("./Reports/reports");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Public routes
app.post("/api/register", registerUser);
app.post("/api/login", loginUser);
app.post("/api/upload", updateName);
app.get("/api/reports/public", getPublicReports);

// Protected routes
app.get("/api/profile", verifyToken, userInfo);
app.get("/api/reports", verifyToken, getReports);
app.get("/api/reports/mine", verifyToken, requireRole("citizen"), getMyReports);
app.get(
  "/api/reports/pending",
  verifyToken,
  requireRole("personnel"),
  getPendingReports,
);
app.post("/api/reports", verifyToken, requireRole("citizen"), createReport);
app.patch(
  "/api/reports/:id/status",
  verifyToken,
  requireRole("personnel"),
  updateStatus,
);

// Admin routes
app.get("/api/admin/users", verifyToken, requireRole("admin"), getUsers);
app.delete(
  "/api/admin/users/:id",
  verifyToken,
  requireRole("admin"),
  deleteUser,
);

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;