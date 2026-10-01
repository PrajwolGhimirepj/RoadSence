const sql = require("mssql");
const { poolPromise } = require("../Connection");

async function getUsers(req, res) {
  try {
    const pool = await poolPromise;
    const result = await pool.request().query(`
      SELECT u.id, u.email, u.role, COUNT(r.id) AS report_count
      FROM users u
      LEFT JOIN Reports r ON r.reporter_id = u.id
      GROUP BY u.id, u.email, u.role
      ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'personnel' THEN 1 ELSE 2 END, u.id
    `);
    return res.json(result.recordset);
  } catch (err) {
    console.error("Get users failed:", err.message);
    return res.status(500).json({ error: "Failed to load accounts" });
  }
}

async function deleteUser(req, res) {
  const id = Number(req.params.id);

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: "Invalid account id" });
  }
  if (id === Number(req.user.id)) {
    return res.status(400).json({ error: "You cannot delete your own account" });
  }

  try {
    const pool = await poolPromise;

    const found = await pool
      .request()
      .input("id", sql.Int, id)
      .query("SELECT role FROM users WHERE id = @id");

    if (!found.recordset.length) {
      return res.status(404).json({ error: "Account not found" });
    }
    if (found.recordset[0].role === "admin") {
      return res.status(403).json({ error: "Admin accounts cannot be deleted" });
    }

    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      // Duplicates of this user's reports become standalone reports
      await new sql.Request(tx).input("id", sql.Int, id).query(`
        UPDATE Reports SET master_report_id = NULL
        WHERE master_report_id IN (SELECT id FROM Reports WHERE reporter_id = @id)
      `);
      // Keep reports this user reviewed, just clear the reviewer
      await new sql.Request(tx)
        .input("id", sql.Int, id)
        .query("UPDATE Reports SET verified_by = NULL WHERE verified_by = @id");
      // Remove the user's own reports, then the account
      await new sql.Request(tx)
        .input("id", sql.Int, id)
        .query("DELETE FROM Reports WHERE reporter_id = @id");
      await new sql.Request(tx)
        .input("id", sql.Int, id)
        .query("DELETE FROM users WHERE id = @id");
      await tx.commit();
    } catch (inner) {
      await tx.rollback();
      throw inner;
    }

    return res.json({ message: "Account deleted" });
  } catch (err) {
    console.error("Delete user failed:", err.message);
    return res.status(500).json({ error: "Failed to delete account" });
  }
}

module.exports = { getUsers, deleteUser };