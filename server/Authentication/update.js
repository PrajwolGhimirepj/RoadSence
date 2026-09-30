const sql = require("mssql");
const { poolPromise } = require("../Connection");

async function updateName(req, res) {
  const rawName = req.body?.name;
  console.log(rawName);
  const name = typeof rawName === "string" ? rawName.trim() : "";
  console.log(name);
  if (!name) {
    return res.status(400).json({ error: "Name is required" });
  }

  try {
    const pool = await poolPromise;

    await pool
      .request()
      .input("name", sql.VarChar(255), name)
      .query("INSERT INTO Usertest (name) VALUES (@name)");

    return res.status(201).json({ message: "Name updated" });
  } catch (error) {
    console.error("Failed to update name:", error.message);
    return res.status(500).json({ error: "Failed to update name" });
  }
}

module.exports = { updateName };
