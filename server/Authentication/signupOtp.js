// Stores signup challenges in SQL, limits requests and attempts, and creates accounts after code verification.
const {
  randomInt,
  randomUUID,
  createHmac,
  timingSafeEqual,
} = require("node:crypto");
const sql = require("mssql");
const bcrypt = require("bcryptjs");
const { ALL_ACCOUNTS, ACCOUNT_LOCK, assertEmailAvailable } = require("./accounts");

// Create a verification error carrying an HTTP status and optional retry delay.
function otpError(status, message, retryAfter) {
  return Object.assign(new Error(message), { status, retryAfter });
}

// Hash a code with its challenge ID and email using the server secret.
function codeHash(id, email, code) {
  if (!process.env.JWT_SECRET)
    throw new Error("JWT_SECRET is required for signup verification.");
  return createHmac("sha256", process.env.JWT_SECRET)
    .update(`${id}:${email}:${code}`)
    .digest("hex");
}

// Run an action in a SQL transaction, committing success and rolling back failure.
async function inTransaction(pool, action) {
  const transaction = new sql.Transaction(pool);
  await transaction.begin();
  try {
    const result = await action(transaction);
    await transaction.commit();
    return result;
  } catch (error) {
    await transaction.rollback().catch(/* Preserve the original failure if rollback also fails. */ () => {});
    throw error;
  }
}

// Reserve a random signup code after checking existing accounts and email/IP request limits.
async function issueChallenge(pool, email, ip) {
  const id = randomUUID();
  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  await inTransaction(pool, /* Reserve a rate-limited challenge while holding the signup lock. */ async (transaction) => {
    // Serialize reservations across API processes, without holding a lock during SMTP.
    await new sql.Request(transaction).query(`
      DECLARE @lock INT;
      EXEC @lock = sp_getapplock @Resource = 'roadsense-signup-otp',
        @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000;
      IF @lock < 0 THROW 50001, 'Signup verification is busy.', 1;
      DELETE FROM dbo.Signup_Challenges WHERE Created_At < DATEADD(HOUR, -1, SYSUTCDATETIME());`);
    const state = await new sql.Request(transaction)
      .input("Email", sql.VarChar(254), email)
      .input("IP", sql.VarChar(64), ip).query(`SELECT
        (SELECT COUNT(*) FROM (${ALL_ACCOUNTS}) accounts WHERE LOWER(LTRIM(RTRIM(Email))) = @Email) AS Existing,
        (SELECT COUNT(*) FROM dbo.Signup_Challenges WHERE Email = @Email) AS EmailCount,
        (SELECT COUNT(*) FROM dbo.Signup_Challenges WHERE Request_IP = @IP) AS IPCount,
        (SELECT MAX(DATEDIFF(SECOND, SYSUTCDATETIME(), DATEADD(SECOND, 60, Created_At)))
          FROM dbo.Signup_Challenges WHERE Email = @Email) AS Cooldown`);
    const row = state.recordset[0];
    if (row.Existing)
      throw otpError(409, "Email already registered. Please log in.");
    if (row.Cooldown > 0)
      throw otpError(
        429,
        "Please wait before requesting another code.",
        row.Cooldown,
      );
    if (row.EmailCount >= 5 || row.IPCount >= 20) {
      throw otpError(
        429,
        "Too many verification requests. Please try again in an hour.",
        3600,
      );
    }
    await new sql.Request(transaction)
      .input("ID", sql.UniqueIdentifier, id)
      .input("Email", sql.VarChar(254), email)
      .input("IP", sql.VarChar(64), ip)
      .input("Hash", sql.Char(64), codeHash(id, email, code))
      .query(`INSERT INTO dbo.Signup_Challenges (Challenge_ID, Email, Request_IP, Code_Hash, Expires_At)
        VALUES (@ID, @Email, @IP, @Hash, DATEADD(MINUTE, 10, SYSUTCDATETIME()))`);
  });
  return { id, code };
}

// Activate the delivered code and invalidate older challenges for the same email.
async function activateChallenge(pool, id, email) {
  await inTransaction(pool, /* Replace the active email challenge within the transaction. */ async (transaction) => {
    await new sql.Request(transaction)
      .input("ID", sql.UniqueIdentifier, id)
      .input("Email", sql.VarChar(254), email).query(`
        UPDATE dbo.Signup_Challenges SET Active = 0, Code_Hash = NULL WHERE Email = @Email AND Challenge_ID <> @ID;
        UPDATE dbo.Signup_Challenges SET Active = 1 WHERE Challenge_ID = @ID;`);
  });
}

// Check code expiry and attempts, then hash the password and create the verified account.
async function createVerifiedUser(pool, value, id, code) {
  const result = await inTransaction(pool, /* Verify the locked challenge and persist the account or failed attempt. */ async (transaction) => {
    await new sql.Request(transaction).query(ACCOUNT_LOCK);
    const request = new sql.Request(transaction)
      .input("ID", sql.UniqueIdentifier, id)
      .input("Email", sql.VarChar(254), value.Email);
    const challenge = (
      await request.query(`SELECT Code_Hash, Attempts,
        CASE WHEN Expires_At > SYSUTCDATETIME() THEN 1 ELSE 0 END AS Valid
      FROM dbo.Signup_Challenges WITH (UPDLOCK, HOLDLOCK)
      WHERE Challenge_ID = @ID AND Email = @Email AND Active = 1`)
    ).recordset[0];
    if (!challenge || !challenge.Valid || challenge.Attempts >= 5) {
      return {
        error:
          "This code has expired or is no longer valid. Request a new code.",
      };
    }
    await request.query(
      "UPDATE dbo.Signup_Challenges SET Attempts = Attempts + 1 WHERE Challenge_ID = @ID",
    );
    if (
      !timingSafeEqual(
        Buffer.from(challenge.Code_Hash, "hex"),
        Buffer.from(codeHash(id, value.Email, code), "hex"),
      )
    ) {
      return {
        error:
          challenge.Attempts === 4
            ? "Too many incorrect attempts. Request a new code."
            : "Incorrect verification code.",
      };
    }
    const password = await bcrypt.hash(value.Password, 10);
    await assertEmailAvailable(transaction, value.Email);
    const user = (
      await new sql.Request(transaction)
        .input("UserName", sql.NVarChar(100), value.UserName)
        .input("Email", sql.VarChar(254), value.Email)
        .input("Password", sql.VarChar(255), password)
        .input("Profile_Image", sql.NVarChar(2048), value.Profile_Image)
        .query(`INSERT INTO dbo.Users (UserName, Email, Password_Hash, Profile_Image)
        OUTPUT INSERTED.User_ID, INSERTED.UserName, INSERTED.Email, INSERTED.Profile_Image, INSERTED.Role
        VALUES (@UserName, @Email, @Password, @Profile_Image)`)
    ).recordset[0];
    await request.query(
      "UPDATE dbo.Signup_Challenges SET Active = 0, Code_Hash = NULL WHERE Challenge_ID = @ID",
    );
    return { user };
  });
  // Incorrect attempts must commit, so throw only after the transaction completes.
  if (result.error) throw otpError(400, result.error);
  return result.user;
}

module.exports = {
  issueChallenge,
  activateChallenge,
  createVerifiedUser,
  codeHash,
};
