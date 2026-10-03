// Enforces rolling submission limits through a durable SQL ledger and serialized per-account checks.
const sql = require("mssql");
const { getPool } = require("../Connection");
const { GROUP_LOCK } = require("./groups");

const RULES = [
  { key: "burst", minutes: 5, limit: 10, newLimit: 5, hours: 2 },
  { key: "hourly", minutes: 60, limit: 20, newLimit: 10, hours: 2 },
  { key: "daily", minutes: 1440, limit: 50, newLimit: 20, hours: 6 },
];

// Find submission windows whose count reaches the applicable new or established account limit.
function reachedRules(counts, isNew, extra = 0) {
  return RULES.filter(/* Compare this window's count with the applicable account limit. */ (rule) => Number(counts[rule.key]) + extra >= (isNew ? rule.newLimit : rule.limit));
}

// Send a reporting-paused response with an HTTP retry header and remaining seconds.
function blockedResponse(res, seconds) {
  const wait = Math.max(1, Math.ceil(seconds));
  res.set("Retry-After", String(wait));
  return res.status(429).json({
    error: `Reporting is paused. Please try again in ${Math.ceil(wait / 60)} minute(s).`,
    blocked: true,
    seconds_left: wait,
  });
}

// Read recent submission counts and calculate the remaining block or rolling-window wait.
async function submissionState(request, userID) {
  const result = await request.input("User_ID", sql.Int, userID).query(`
    SELECT DATEDIFF(SECOND, SYSUTCDATETIME(), Report_Blocked_Until) AS Seconds_Left,
      CASE WHEN Created_At > DATEADD(HOUR, -24, SYSUTCDATETIME()) THEN 1 ELSE 0 END AS Is_New
    FROM dbo.Users WHERE User_ID = @User_ID`);
  const user = result.recordset[0];
  if (!user) return null;
  const counts = await request.query(`SELECT ${RULES.map(/* Build a SQL count expression for this configured submission window. */ (rule) =>
    `COUNT(CASE WHEN Created_At > DATEADD(MINUTE, -${rule.minutes}, SYSUTCDATETIME()) THEN 1 END) AS ${rule.key}`
  ).join(", ")} FROM dbo.Report_Submissions
    WHERE User_ID = @User_ID AND Created_At > DATEADD(DAY, -1, SYSUTCDATETIME())`);
  let seconds = Math.max(0, Number(user.Seconds_Left) || 0);
  // An expired block does not restart while a rolling window is still full.
  for (const rule of reachedRules(counts.recordset[0], user.Is_New)) {
    const skip = counts.recordset[0][rule.key] - (user.Is_New ? rule.newLimit : rule.limit);
    const expiry = await request.query(`SELECT DATEDIFF(SECOND, SYSUTCDATETIME(),
        DATEADD(MINUTE, ${rule.minutes}, Created_At)) AS Seconds_Left
      FROM dbo.Report_Submissions
      WHERE User_ID = @User_ID AND Created_At > DATEADD(MINUTE, -${rule.minutes}, SYSUTCDATETIME())
      ORDER BY Created_At, Submission_ID OFFSET ${skip} ROWS FETCH NEXT 1 ROWS ONLY`);
    seconds = Math.max(seconds, Number(expiry.recordset[0]?.Seconds_Left) || 1);
  }
  return { seconds, counts: counts.recordset[0], isNew: Boolean(user.Is_New) };
}

// Return whether the signed-in account can submit reports and how long it must wait.
async function getBlockStatus(req, res) {
  const state = await submissionState((await getPool()).request(), req.user.User_ID);
  if (!state) return res.status(401).json({ error: "Please log in again." });
  return res.json({ blocked: state.seconds > 0, seconds_left: state.seconds });
}

// Serialize count/check/insert per account, including parallel HTTP submissions.
// Serialize account submission checks, insert the report and ledger entry, and apply any new block.
async function createProtectedReport(pool, req, res, insert) {
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    await new sql.Request(tx).query(GROUP_LOCK);
    const lock = await new sql.Request(tx)
      .input("Resource", sql.NVarChar(255), `report_submit_${req.user.User_ID}`)
      .query(`DECLARE @result INT;
        EXEC @result = sys.sp_getapplock @Resource = @Resource,
          @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
        SELECT @result AS Result;`);
    if (lock.recordset[0].Result < 0) {
      await tx.rollback();
      return blockedResponse(res, 1);
    }
    const state = await submissionState(new sql.Request(tx), req.user.User_ID);
    if (!state || state.seconds > 0) {
      await tx.rollback();
      return state ? blockedResponse(res, state.seconds)
        : res.status(401).json({ error: "Please log in again." });
    }
    const report = await insert(new sql.Request(tx));
    await new sql.Request(tx).input("User_ID", sql.Int, req.user.User_ID).query(`
      DELETE FROM dbo.Report_Submissions
        WHERE User_ID = @User_ID AND Created_At <= DATEADD(DAY, -1, SYSUTCDATETIME());
      INSERT INTO dbo.Report_Submissions(User_ID) VALUES (@User_ID);`);
    const reached = reachedRules(state.counts, state.isNew, 1);
    if (reached.length) {
      await new sql.Request(tx).input("User_ID", sql.Int, req.user.User_ID)
        .input("Hours", sql.Int, Math.max(...reached.map(/* Read block durations to select the longest applicable wait. */ (rule) => rule.hours)))
        .query(`UPDATE dbo.Users SET Report_Blocked_Until = DATEADD(HOUR, @Hours, SYSUTCDATETIME())
          WHERE User_ID = @User_ID AND (Report_Blocked_Until IS NULL OR Report_Blocked_Until <= SYSUTCDATETIME())`);
    }
    await tx.commit();
    return res.status(201).json(report);
  } catch (error) {
    await tx.rollback().catch(/* Preserve the original error if rollback also fails. */ () => {});
    throw error;
  }
}

module.exports = { RULES, reachedRules, getBlockStatus, createProtectedReport };
