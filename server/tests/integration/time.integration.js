// Exercises the live SQL/API flow for Nepal report time formatting and timestamp migration using temporary or mocked test fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const { getPool } = require("../../Connection");

test("Nepal timestamp migration preserves instants, defaults, NULLs and repeat runs", /* Check that Nepal timestamp migration preserves instants, defaults, NULLs and repeat runs. */ async () => {
  const pool = await getPool();
  const suffix = randomUUID().replaceAll("-", "");
  const table = `dbo.ReportTimeTest_${suffix}`;
  const migration = (await fs.readFile(path.join(__dirname, "../../Database/report-time.sql"), "utf8"))
    .replaceAll("dbo.Reports", table)
    .replaceAll("DF_Reports_Created_At", `DF_ReportTimeTest_${suffix}`);
  try {
    await pool.request().batch(`CREATE TABLE ${table} (
      ID INT PRIMARY KEY, Created_At DATETIME2 NULL DEFAULT SYSUTCDATETIME(), Reviewed_At DATETIME2 NULL);
      INSERT INTO ${table} VALUES (1, '2026-10-01T18:15:00', '2026-10-02T00:00:00'), (2, NULL, NULL);`);
    for (let run = 0; run < 2; run++) {
      await pool.request().batch(migration);
      const rows = (await pool.request().query(`SELECT *,
        DATEPART(TZOFFSET, Created_At) AS Created_Offset,
        DATEPART(TZOFFSET, Reviewed_At) AS Reviewed_Offset,
        CONVERT(VARCHAR(40), CONVERT(DATETIME2, Created_At), 126) AS Local_Created
        FROM ${table} ORDER BY ID`)).recordset;
      assert.equal(rows[0].Created_At.toISOString(), "2026-10-01T18:15:00.000Z");
      assert.equal(rows[0].Reviewed_At.toISOString(), "2026-10-02T00:00:00.000Z");
      assert.equal(rows[0].Created_Offset, 345);
      assert.equal(rows[0].Reviewed_Offset, 345);
      assert.match(rows[0].Local_Created, /^2026-10-02T00:00:00(?:\.0+)?$/);
      assert.equal(rows[1].Created_At, null);
      assert.equal(rows[1].Reviewed_At, null);
    }
    const fresh = (await pool.request().query(`INSERT INTO ${table}(ID) VALUES (3);
      SELECT DATEPART(TZOFFSET, Created_At) AS Offset,
        ABS(DATEDIFF(SECOND, SYSUTCDATETIME(), Created_At)) AS Age
      FROM ${table} WHERE ID = 3`)).recordset[0];
    assert.equal(fresh.Offset, 345);
    assert.ok(fresh.Age <= 5);
    // DATETIME2 cutoffs must still compare by instant with DATETIMEOFFSET reports.
    const visible = (await pool.request().query(`SELECT ID FROM ${table}
      WHERE ID = 1 AND Created_At > CONVERT(DATETIME2, '2026-10-01T18:14:59')
        AND Created_At < CONVERT(DATETIME2, '2026-10-01T18:15:01')`)).recordset;
    assert.equal(visible.length, 1);
  } finally {
    await pool.request().batch(`DROP TABLE IF EXISTS ${table}`);
    await pool.close();
  }
});
