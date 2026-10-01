const sql = require("mssql");
const { poolPromise } = require("../Connection");
const { sendMail } = require("../Mail/mailer");

async function createReport(req, res) {
  const { latitude, longitude, conditions, severity, description } =
    req.body || {};

  const lat = Number(latitude);
  const lng = Number(longitude);
  const conditionText = Array.isArray(conditions) ? conditions.join(", ") : "";

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return res.status(400).json({ error: "Invalid latitude" });
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    return res.status(400).json({ error: "Invalid longitude" });
  }
  if (!conditionText) {
    return res.status(400).json({ error: "Select at least one condition" });
  }
  if (!["Low", "Moderate", "High"].includes(severity)) {
    return res.status(400).json({ error: "Invalid severity" });
  }

  try {
    const pool = await poolPromise;

    // Find open original reports within 100 m
    const nearby = await pool
      .request()
      .input("lat", sql.Float, lat)
      .input("lng", sql.Float, lng).query(`
        SELECT id, conditions
        FROM Reports
        WHERE master_report_id IS NULL
          AND status IN ('Pending', 'Verified')
          AND geography::Point(latitude, longitude, 4326)
                .STDistance(geography::Point(@lat, @lng, 4326)) <= 100
      `);

    // Same condition type means duplicate
    const newConditions = conditionText.split(", ");
    const master = nearby.recordset.find((r) =>
      r.conditions.split(", ").some((c) => newConditions.includes(c)),
    );

    const result = await pool
      .request()
      .input("reporter_id", sql.Int, req.user.id)
      .input("latitude", sql.Decimal(9, 6), lat)
      .input("longitude", sql.Decimal(9, 6), lng)
      .input("conditions", sql.VarChar(255), conditionText)
      .input("severity", sql.VarChar(10), severity)
      .input("description", sql.VarChar(500), description || null)
      .input("master", sql.Int, master ? master.id : null).query(`
        INSERT INTO Reports (reporter_id, latitude, longitude, conditions, severity, description, master_report_id)
        OUTPUT INSERTED.*
        VALUES (@reporter_id, @latitude, @longitude, @conditions, @severity, @description, @master)
      `);

    return res.status(201).json(result.recordset[0]);
  } catch (err) {
    console.error("Create report failed:", err.message);
    return res.status(500).json({ error: "Failed to create report" });
  }
}

async function getReports(req, res) {
  try {
    const pool = await poolPromise;
    const isStaff = ["personnel", "admin"].includes(req.user.role);

    // Rejected reports and verified duplicates are not drawn on the map
    const query = isStaff
      ? `SELECT * FROM Reports
         WHERE status <> 'Rejected' AND master_report_id IS NULL
         ORDER BY created_at DESC`
      : `SELECT * FROM Reports
         WHERE status <> 'Rejected'
           AND ((status = 'Verified' AND master_report_id IS NULL) OR reporter_id = @uid)
         ORDER BY created_at DESC`;

    const result = await pool
      .request()
      .input("uid", sql.Int, req.user.id)
      .query(query);

    return res.json(result.recordset);
  } catch (err) {
    console.error("Get reports failed:", err.message);
    return res.status(500).json({ error: "Failed to load reports" });
  }
}

async function getMyReports(req, res) {
  try {
    const pool = await poolPromise;
    const result = await pool.request().input("uid", sql.Int, req.user.id)
      .query(`
        SELECT id, conditions, severity, description, status, master_report_id, created_at
        FROM Reports
        WHERE reporter_id = @uid
        ORDER BY created_at DESC
      `);
    return res.json(result.recordset);
  } catch (err) {
    console.error("Get my reports failed:", err.message);
    return res.status(500).json({ error: "Failed to load your reports" });
  }
}

async function getPublicReports(req, res) {
  try {
    const pool = await poolPromise;
    const result = await pool.request().query(`
      SELECT id, latitude, longitude, conditions, severity, description, status, created_at
      FROM Reports
      WHERE status = 'Verified' AND master_report_id IS NULL
      ORDER BY created_at DESC
    `);
    return res.json(result.recordset);
  } catch (err) {
    console.error("Get public reports failed:", err.message);
    return res.status(500).json({ error: "Failed to load reports" });
  }
}

async function getPendingReports(req, res) {
  try {
    const pool = await poolPromise;
    const result = await pool.request().query(`
      SELECT r.id, r.latitude, r.longitude, r.conditions, r.severity,
             r.description, r.created_at, u.email AS reporter_email,
             (SELECT COUNT(*) FROM Reports d WHERE d.master_report_id = r.id) AS duplicate_count
      FROM Reports r
      JOIN users u ON u.id = r.reporter_id
      WHERE r.status = 'Pending' AND r.master_report_id IS NULL
      ORDER BY r.created_at ASC
    `);
    return res.json(result.recordset);
  } catch (err) {
    console.error("Get pending failed:", err.message);
    return res.status(500).json({ error: "Failed to load pending reports" });
  }
}

// Emails every reporter affected by a decision (main report and its duplicates)
async function notifyReporters(pool, masterId, status) {
  try {
    const result = await pool.request().input("id", sql.Int, masterId).query(`
      SELECT r.id, r.conditions, u.email
      FROM Reports r
      JOIN users u ON u.id = r.reporter_id
      WHERE r.id = @id OR r.master_report_id = @id
    `);

    const verdict = status === "Verified" ? "verified" : "rejected";
    const outcome =
      status === "Verified"
        ? "It is now shown as an official road condition on the map."
        : "It has been removed from the map.";

    for (const row of result.recordset) {
      const isMain = row.id === masterId;
      const text = isMain
        ? `Hello,\n\nYour report #${row.id} (${row.conditions}) was reviewed by road personnel and has been ${verdict}.\n${outcome}\n\nRoadSense`
        : `Hello,\n\nThe problem you reported (report #${row.id}, ${row.conditions}) was already reported nearby as report #${masterId}. Both reports were handled together and have been ${verdict}.\n${outcome}\n\nRoadSense`;

      await sendMail(row.email, `RoadSense: report #${row.id} ${verdict}`, text);
    }
  } catch (err) {
    console.error("Notify failed:", err.message);
  }
}

async function updateStatus(req, res) {
  const id = Number(req.params.id);
  const { status } = req.body || {};

  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: "Invalid report id" });
  }
  if (!["Verified", "Rejected"].includes(status)) {
    return res
      .status(400)
      .json({ error: "Status must be Verified or Rejected" });
  }

  try {
    const pool = await poolPromise;
    const tx = new sql.Transaction(pool);
    await tx.begin();

    let masterRow;
    try {
      // 1. Decide on the main report
      const master = await new sql.Request(tx)
        .input("id", sql.Int, id)
        .input("status", sql.VarChar(10), status)
        .input("uid", sql.Int, req.user.id).query(`
          UPDATE Reports
          SET status = @status, verified_by = @uid
          OUTPUT INSERTED.*
          WHERE id = @id AND status = 'Pending'
        `);

      if (!master.recordset.length) {
        await tx.rollback();
        return res
          .status(404)
          .json({ error: "Report not found or already reviewed" });
      }
      masterRow = master.recordset[0];

      // 2. Same decision for every duplicate linked to it
      await new sql.Request(tx)
        .input("id", sql.Int, id)
        .input("status", sql.VarChar(10), status)
        .input("uid", sql.Int, req.user.id).query(`
          UPDATE Reports
          SET status = @status, verified_by = @uid
          WHERE master_report_id = @id AND status = 'Pending'
        `);

      await tx.commit();
    } catch (inner) {
      try {
        await tx.rollback();
      } catch {
        // already rolled back
      }
      throw inner;
    }

    // 3. After the commit, email everyone affected (not awaited)
    notifyReporters(pool, id, status);

    return res.json(masterRow);
  } catch (err) {
    console.error("Update status failed:", err.message);
    return res.status(500).json({ error: "Failed to update report" });
  }
}

module.exports = {
  createReport,
  getReports,
  getMyReports,
  getPublicReports,
  getPendingReports,
  updateStatus,
};