const sql = require("mssql");
const { poolPromise } = require("../Connection");

async function userInfo(req, res) {
  try {
    const pool = await poolPromise;

    const result = await pool.request().input("id", sql.Int, req.user.id)
      .query(`
        SELECT
          email    
        FROM Users
        WHERE id = @id
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    res.json(result.recordset[0]);
  } catch (err) {
    console.error(err);

    res.status(500).json({
      message: "Server Error",
    });
  }
}

module.exports = userInfo;
