// Verify final-schema timestamps and repeated setup without legacy migrations.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const sql = require("mssql");
const { getPool } = require("../../Connection");
const { setupDatabase } = require("../../Database/setup");

test("final schema stores Nepal offsets, preserves instants and survives repeated setup", async () => {
  await setupDatabase();
  const pool = await getPool();
  let userID;
  try {
    userID = (await pool.request().input("Email", sql.VarChar(254), `time-${randomUUID()}@example.com`)
      .query(`INSERT INTO dbo.Users(UserName, Email, Password) OUTPUT INSERTED.User_ID
        VALUES ('Time fixture', @Email, 'unused')`)).recordset[0].User_ID;
    await pool.request().input("User", sql.Int, userID).query(`
      INSERT INTO dbo.Reports(User_ID, Latitude, Longitude, Description, Severity, Condition_Type)
        VALUES (@User, 0, 0, 'Default time', 'Low', 'Pothole');
      INSERT INTO dbo.Reports(User_ID, Latitude, Longitude, Description, Severity, Condition_Type, Created_At, Reviewed_At)
        VALUES (@User, 0, 0, 'Explicit time', 'Low', 'Pothole', '2026-10-02T00:00:00+05:45', '2026-10-02T05:45:00+05:45'),
               (@User, 0, 0, 'Unknown time', 'Low', 'Pothole', NULL, NULL);`);
    for (let run = 0; run < 2; run++) {
      await setupDatabase();
      const rows = (await pool.request().input("User", sql.Int, userID).query(`SELECT *,
        DATEPART(TZOFFSET, Created_At) AS Created_Offset,
        DATEPART(TZOFFSET, Reviewed_At) AS Reviewed_Offset,
        ABS(DATEDIFF(SECOND, SYSDATETIMEOFFSET(), Created_At)) AS Age,
        CONVERT(VARCHAR(40), CONVERT(DATETIME2, Created_At), 126) AS Local_Created
        FROM dbo.Reports WHERE User_ID = @User ORDER BY Report_ID`)).recordset;
      assert.equal(rows.length, 3);
      assert.equal(rows[0].Created_Offset, 345);
      assert.ok(rows[0].Age <= 10);
      assert.equal(rows[1].Created_At.toISOString(), "2026-10-01T18:15:00.000Z");
      assert.equal(rows[1].Reviewed_At.toISOString(), "2026-10-02T00:00:00.000Z");
      assert.equal(rows[1].Created_Offset, 345);
      assert.equal(rows[1].Reviewed_Offset, 345);
      assert.match(rows[1].Local_Created, /^2026-10-02T00:00:00(?:\.0+)?$/);
      assert.equal(rows[2].Created_At, null);
      assert.equal(rows[2].Reviewed_At, null);
    }
  } finally {
    if (userID) await pool.request().input("User", sql.Int, userID)
      .query("DELETE FROM dbo.Reports WHERE User_ID = @User; DELETE FROM dbo.Users WHERE User_ID = @User");
    await pool.close();
  }
});
