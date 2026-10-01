const sql = require("mssql");
const { poolPromise } = require("../Connection");
const { sendMail } = require("../Mail/mailer");

const COMMUNITY_HOURS = 48; // how long other people's pending reports stay visible

// ---------------------------------------------------------------------
// Report submission protection
// Every report counts (duplicates, different places, later rejected ones).
// If ANY rule is reached the account is blocked from reporting for the
// rule's blockHours. When several rules are reached at once, the longest
// block is used.
// ---------------------------------------------------------------------
const REPORT_RULES = [
  {
    key: "burst",
    minutes: 5, // 10 reports in 5 minutes -> blocked 2 hours
    limit: 10,
    newAccountLimit: 5, // stricter for accounts younger than NEW_ACCOUNT_HOURS
    blockHours: 2,
    message: "You are submitting reports too quickly.",
  },
  {
    key: "hour",
    minutes: 60, // 20 reports in 1 hour -> blocked 2 hours (catches slow spam)
    limit: 20,
    newAccountLimit: 10,
    blockHours: 2,
    message: "You have submitted too many reports in the last hour.",
  },
  {
    key: "day",
    minutes: 24 * 60, // 50 reports in 24 hours -> blocked 6 hours (backstop)
    limit: 50,
    newAccountLimit: 20,
    blockHours: 6,
    message: "You have reached the daily report limit.",
  },
];

// An account is "new" for its first 24 hours
const NEW_ACCOUNT_HOURS = 24;

const MAX_WINDOW_MINUTES = Math.max(...REPORT_RULES.map((r) => r.minutes));

// Every rule that is at its limit once `extra` more reports are counted
function rulesAtLimit(counts, isNewAccount, extra = 0) {
  return REPORT_RULES.filter((rule) => {
    const limit = isNewAccount ? rule.newAccountLimit : rule.limit;
    return counts[rule.key] + extra >= limit;
  });
}

// The one of those with the longest block, or null
function findTriggeredRule(counts, isNewAccount, extra = 0) {
  let worst = null;
  for (const rule of rulesAtLimit(counts, isNewAccount, extra)) {
    if (!worst || rule.blockHours > worst.blockHours) worst = rule;
  }
  return worst;
}

// "1 hour 59 minutes", "45 minutes", "less than a minute"
function formatWait(totalSeconds) {
  const mins = Math.max(1, Math.ceil(totalSeconds / 60));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const parts = [];
  if (h) parts.push(`${h} hour${h > 1 ? "s" : ""}`);
  if (m) parts.push(`${m} minute${m > 1 ? "s" : ""}`);
  return parts.join(" ");
}

// Distinct people who reported this problem (the original plus its duplicates)
const REPORTER_COUNT_SQL = `
  (SELECT COUNT(DISTINCT x.reporter_id)
   FROM Reports x
   WHERE x.id = r.id OR x.master_report_id = r.id)`;


async function createReport(req, res) {
  const { latitude, longitude, conditions, severity, description } =
    req.body || {};

  const lat = Number(latitude);
  const lng = Number(longitude);
  const conditionText = Array.isArray(conditions)
    ? conditions.join(", ")
    : "";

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

  let tx = null;
  let txOpen = false;

  // Ends the transaction exactly once
  const finish = async (commit) => {
    if (!txOpen) return;
    txOpen = false;
    if (commit) await tx.commit();
    else await tx.rollback();
  };

  // Blocks the account. Never shortens or extends a block that is already
  // active (the WHERE clause only matches an unblocked / expired account).
  const applyBlock = async (hours) => {
    const r = await new sql.Request(tx)
      .input("uid", sql.Int, req.user.id)
      .input("hours", sql.Int, hours)
      .query(`
        UPDATE Users
        SET report_blocked_until = DATEADD(HOUR, @hours, SYSDATETIME())
        OUTPUT INSERTED.report_blocked_until
        WHERE id = @uid
          AND (report_blocked_until IS NULL
               OR report_blocked_until <= SYSDATETIME())
      `);
    return r.recordset[0]?.report_blocked_until || null;
  };

  try {
    const pool = await poolPromise;

    tx = new sql.Transaction(pool);
    await tx.begin();
    txOpen = true;

    // ---------------------------------------------------------
    // PER-USER LOCK
    // Only one report submission per user is checked + inserted at a
    // time. Without this, several simultaneous requests all read the
    // same low count and every one of them gets through.
    // The lock is released automatically on commit / rollback.
    // ---------------------------------------------------------
    const lock = await new sql.Request(tx)
      .input("res", sql.NVarChar(255), `report_submit_${req.user.id}`)
      .query(`
        DECLARE @r INT;
        EXEC @r = sp_getapplock
          @Resource = @res,
          @LockMode = 'Exclusive',
          @LockOwner = 'Transaction',
          @LockTimeout = 10000;
        SELECT @r AS result;
      `);

    if (lock.recordset[0].result < 0) {
      await finish(false);
      return res.status(429).json({
        error: "Too many requests at once. Please try again in a moment.",
      });
    }

    // ---------------------------------------------------------
    // IS THE ACCOUNT ALREADY BLOCKED?
    // Remaining time is computed by SQL Server itself so it is never
    // affected by time-zone differences between the DB and this server.
    // ---------------------------------------------------------
    const blockCheck = await new sql.Request(tx)
      .input("uid", sql.Int, req.user.id)
      .query(`
        SELECT
          report_blocked_until,
          DATEDIFF(SECOND, SYSDATETIME(), report_blocked_until) AS seconds_left,
          DATEDIFF(MINUTE, created_at, SYSDATETIME()) AS account_age_minutes
        FROM Users
        WHERE id = @uid
      `);

    if (!blockCheck.recordset.length) {
      await finish(false);
      return res.status(401).json({ error: "User account not found" });
    }

    const {
      report_blocked_until: blockedUntil,
      seconds_left: secondsLeft,
      account_age_minutes: accountAgeMinutes,
    } = blockCheck.recordset[0];

    if (blockedUntil && secondsLeft > 0) {
      await finish(false);
      return res.status(429).json({
        error: `You are blocked from submitting reports. Please try again in ${formatWait(secondsLeft)}.`,
        blocked_until: blockedUntil,
        seconds_left: secondsLeft,
      });
    }

    const isNewAccount = accountAgeMinutes < NEW_ACCOUNT_HOURS * 60;

    // ---------------------------------------------------------
    // COUNT RECENT REPORTS FOR EVERY WINDOW IN ONE QUERY
    // ---------------------------------------------------------
    const countSelect = REPORT_RULES.map(
      (r) => `
        ISNULL(SUM(CASE
          WHEN created_at > DATEADD(MINUTE, -${r.minutes}, SYSDATETIME())
          THEN 1 ELSE 0 END), 0) AS ${r.key}`
    ).join(",");

    const countReports = async () => {
      const r = await new sql.Request(tx)
        .input("uid", sql.Int, req.user.id)
        .query(`
          SELECT ${countSelect}
          FROM Reports
          WHERE reporter_id = @uid
            AND created_at > DATEADD(MINUTE, -${MAX_WINDOW_MINUTES}, SYSDATETIME())
        `);
      const row = r.recordset[0];
      const counts = {};
      for (const rule of REPORT_RULES) counts[rule.key] = Number(row[rule.key]);
      return counts;
    };

    const counts = await countReports();

    // Still at a limit although no block is active (e.g. the 6-hour block
    // ended but the 24-hour window is still full). The report is refused
    // WITHOUT starting a new block: the user can report again as soon as
    // enough old reports have aged out of the window to drop below the limit.
    const overLimit = rulesAtLimit(counts, isNewAccount);

    if (overLimit.length) {
      let wait = 0;
      let waitRule = overLimit[0];

      for (const rule of overLimit) {
        const limit = isNewAccount ? rule.newAccountLimit : rule.limit;

        // This many of the oldest reports must age out before the count
        // falls below the limit; find the last one that has to leave.
        const mustLeave = counts[rule.key] - limit; // 0-based index

        const r = await new sql.Request(tx)
          .input("uid", sql.Int, req.user.id)
          .input("skip", sql.Int, mustLeave)
          .query(`
            SELECT
              DATEDIFF(
                SECOND,
                SYSDATETIME(),
                DATEADD(MINUTE, ${rule.minutes}, created_at)
              ) AS seconds_left
            FROM Reports
            WHERE reporter_id = @uid
              AND created_at > DATEADD(MINUTE, -${rule.minutes}, SYSDATETIME())
            ORDER BY created_at ASC
            OFFSET @skip ROWS FETCH NEXT 1 ROWS ONLY
          `);

        const secs = Math.max(
          1,
          Number(r.recordset[0]?.seconds_left ?? rule.minutes * 60)
        );

        if (secs > wait) {
          wait = secs;
          waitRule = rule;
        }
      }

      await finish(false); // nothing was changed

      return res.status(429).json({
        error: `${waitRule.message} Please try again in ${formatWait(wait)}.`,
        seconds_left: wait,
      });
    }

    // ---------------------------------------------------------
    // PROXIMITY / DUPLICATE REPORT LOGIC
    // ---------------------------------------------------------

    // Find open original reports within 100 m
    const nearby = await new sql.Request(tx)
      .input("lat", sql.Float, lat)
      .input("lng", sql.Float, lng)
      .query(`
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
      r.conditions
        .split(", ")
        .some((c) => newConditions.includes(c))
    );

    // ---------------------------------------------------------
    // CREATE THE REPORT
    // ---------------------------------------------------------
    const result = await new sql.Request(tx)
      .input("reporter_id", sql.Int, req.user.id)
      .input("latitude", sql.Decimal(9, 6), lat)
      .input("longitude", sql.Decimal(9, 6), lng)
      .input("conditions", sql.VarChar(255), conditionText)
      .input("severity", sql.VarChar(10), severity)
      .input("description", sql.VarChar(500), description || null)
      .input("master", sql.Int, master ? master.id : null)
      .query(`
        INSERT INTO Reports
          (
            reporter_id,
            latitude,
            longitude,
            conditions,
            severity,
            description,
            master_report_id
          )
        OUTPUT INSERTED.*
        VALUES
          (
            @reporter_id,
            @latitude,
            @longitude,
            @conditions,
            @severity,
            @description,
            @master
          )
      `);

    // ---------------------------------------------------------
    // DID THIS REPORT REACH A LIMIT?
    // The report is accepted, then the account is blocked so the
    // next attempt is refused. (+1 = the report just inserted)
    // ---------------------------------------------------------
    const reached = findTriggeredRule(counts, isNewAccount, 1);

    if (reached) {
      await applyBlock(reached.blockHours);
    }

    await finish(true);

    return res.status(201).json(result.recordset[0]);

  } catch (err) {
    if (txOpen) {
      try {
        await finish(false);
      } catch {
        // already rolled back
      }
    }

    console.error("Create report failed:", err.message);
    return res.status(500).json({
      error: "Failed to create report",
    });
  }
}


// Map data for logged in users: one marker per distinct problem.
// Rejected reports are never returned.
//  - staff (personnel/admin): every Pending and Verified original report
//  - citizens: Verified reports, their own, and other citizens' Pending reports
//    from the last COMMUNITY_HOURS hours (shown as dashed "community" markers),
//    plus the original of anything they duplicated
async function getReports(req, res) {
  try {
    const pool = await poolPromise;

    const isStaff = ["personnel", "admin"].includes(req.user.role);

    const visibility = isStaff
      ? ""
      : `AND (
           r.status = 'Verified'
           OR r.reporter_id = @uid
           OR r.created_at > DATEADD(HOUR, -@hours, SYSDATETIME())
           OR EXISTS (
             SELECT 1
             FROM Reports d
             WHERE d.master_report_id = r.id
               AND d.reporter_id = @uid
           )
         )`;

    const result = await pool
      .request()
      .input("uid", sql.Int, Number(req.user.id))
      .input("hours", sql.Int, COMMUNITY_HOURS)
      .query(`
        SELECT
          r.id,
          r.latitude,
          r.longitude,
          r.conditions,
          r.severity,
          r.description,
          r.status,
          r.created_at,
          ${REPORTER_COUNT_SQL} AS reporter_count,

          CASE
            WHEN r.reporter_id = @uid
              OR EXISTS (
                SELECT 1
                FROM Reports d
                WHERE d.master_report_id = r.id
                  AND d.reporter_id = @uid
              )
            THEN 1
            ELSE 0
          END AS is_mine

        FROM Reports r

        WHERE r.status <> 'Rejected'
          AND r.master_report_id IS NULL
          ${visibility}

        ORDER BY r.created_at DESC
      `);

    return res.json(result.recordset);

  } catch (err) {
    console.error("Get reports failed:", err.message);

    return res.status(500).json({
      error: "Failed to load reports",
    });
  }
}


async function getMyReports(req, res) {
  try {
    const pool = await poolPromise;

    const result = await pool
      .request()
      .input("uid", sql.Int, req.user.id)
      .query(`
        SELECT
          id,
          conditions,
          severity,
          description,
          status,
          master_report_id,
          created_at

        FROM Reports

        WHERE reporter_id = @uid
          AND status <> 'Rejected'

        ORDER BY created_at DESC
      `);

    return res.json(result.recordset);

  } catch (err) {
    console.error("Get my reports failed:", err.message);

    return res.status(500).json({
      error: "Failed to load your reports",
    });
  }
}


// Is the logged in user currently blocked from reporting?
// Only the remaining seconds are sent (not a timestamp) so the browser can
// count down without any clock / time-zone differences.
async function getBlockStatus(req, res) {
  try {
    const pool = await poolPromise;

    const result = await pool
      .request()
      .input("uid", sql.Int, req.user.id)
      .query(`
        SELECT
          DATEDIFF(SECOND, SYSDATETIME(), report_blocked_until) AS seconds_left
        FROM Users
        WHERE id = @uid
      `);

    const secondsLeft = Number(result.recordset[0]?.seconds_left);

    if (Number.isFinite(secondsLeft) && secondsLeft > 0) {
      return res.json({ blocked: true, seconds_left: secondsLeft });
    }

    return res.json({ blocked: false, seconds_left: 0 });

  } catch (err) {
    console.error("Get block status failed:", err.message);

    return res.status(500).json({
      error: "Failed to load report status",
    });
  }
}


// Guests: official (Verified) reports only, no reporter details
async function getPublicReports(req, res) {
  try {
    const pool = await poolPromise;

    const result = await pool.request().query(`
      SELECT r.id, r.latitude, r.longitude, r.conditions, r.severity,
             r.description, r.status, r.created_at,
             ${REPORTER_COUNT_SQL} AS reporter_count
      FROM Reports r
      WHERE r.master_report_id IS NULL
        AND r.status = 'Verified'
      ORDER BY r.created_at DESC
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

    const result = await pool
      .request()
      .query(`
        SELECT
          r.id,
          r.latitude,
          r.longitude,
          r.conditions,
          r.severity,
          r.description,
          r.created_at,
          u.email AS reporter_email,

          (
            SELECT COUNT(*)
            FROM Reports d
            WHERE d.master_report_id = r.id
          ) AS duplicate_count

        FROM Reports r

        JOIN users u
          ON u.id = r.reporter_id

        WHERE r.status = 'Pending'
          AND r.master_report_id IS NULL

        ORDER BY r.created_at ASC
      `);

    return res.json(result.recordset);

  } catch (err) {
    console.error("Get pending failed:", err.message);

    return res.status(500).json({
      error: "Failed to load pending reports",
    });
  }
}


// Emails every reporter affected by a decision
// (main report and its duplicates)
async function notifyReporters(pool, masterId, status) {
  try {
    const result = await pool
      .request()
      .input("id", sql.Int, masterId)
      .query(`
        SELECT
          r.id,
          r.conditions,
          u.email

        FROM Reports r

        JOIN users u
          ON u.id = r.reporter_id

        WHERE r.id = @id
           OR r.master_report_id = @id
      `);

    const verdict =
      status === "Verified"
        ? "verified"
        : "rejected";

    const outcome =
      status === "Verified"
        ? "It is now shown as an official road condition on the map."
        : "It has been removed from the map.";

    for (const row of result.recordset) {
      const isMain = row.id === masterId;

      const text = isMain
        ? `Hello,

Your report #${row.id} (${row.conditions}) was reviewed by road personnel and has been ${verdict}.
${outcome}

RoadSense`
        : `Hello,

The problem you reported (report #${row.id}, ${row.conditions}) was already reported nearby as report #${masterId}. Both reports were handled together and have been ${verdict}.
${outcome}

RoadSense`;

      await sendMail(
        row.email,
        `RoadSense: report #${row.id} ${verdict}`,
        text
      );
    }

  } catch (err) {
    console.error("Notify failed:", err.message);
  }
}


async function updateStatus(req, res) {
  const id = Number(req.params.id);
  const { status } = req.body || {};

  if (!Number.isInteger(id)) {
    return res.status(400).json({
      error: "Invalid report id",
    });
  }

  if (!["Verified", "Rejected"].includes(status)) {
    return res
      .status(400)
      .json({
        error: "Status must be Verified or Rejected",
      });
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
        .input("uid", sql.Int, req.user.id)
        .query(`
          UPDATE Reports

          SET
            status = @status,
            verified_by = @uid

          OUTPUT INSERTED.*

          WHERE id = @id
            AND status = 'Pending'
        `);

      if (!master.recordset.length) {
        await tx.rollback();

        return res
          .status(404)
          .json({
            error: "Report not found or already reviewed",
          });
      }

      masterRow = master.recordset[0];

      // 2. Same decision for every duplicate linked to it
      await new sql.Request(tx)
        .input("id", sql.Int, id)
        .input("status", sql.VarChar(10), status)
        .input("uid", sql.Int, req.user.id)
        .query(`
          UPDATE Reports

          SET
            status = @status,
            verified_by = @uid

          WHERE master_report_id = @id
            AND status = 'Pending'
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

    // 3. After the commit, email everyone affected
    //    (not awaited)
    notifyReporters(pool, id, status);

    return res.json(masterRow);

  } catch (err) {
    console.error("Update status failed:", err.message);

    return res.status(500).json({
      error: "Failed to update report",
    });
  }
}


module.exports = {
  createReport,
  getReports,
  getMyReports,
  getBlockStatus,
  getPublicReports,
  getPendingReports,
  updateStatus,
};