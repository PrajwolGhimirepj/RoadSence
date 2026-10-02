// Test-only mail capture. Production routes never read codes from a response or environment bypass.
const assert = require("node:assert/strict");
const sql = require("mssql");
const mailer = require("../Mail/mailer");
const { getPool } = require("../Connection");

function signupFixture(t) {
  const codes = new Map();
  t.mock.method(mailer, "sendSignupOtp", async (email, code) => { codes.set(email, code); });
  return async function registerFixture(base, body) {
    const options = (value) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) });
    const challenge = await fetch(`${base}/register/otp`, options(body));
    if (challenge.status !== 202) return challenge;
    const { challenge_id } = await challenge.json();
    const OTP = codes.get(body.Email.trim().toLowerCase());
    assert.match(OTP, /^\d{6}$/);
    try {
      return await fetch(`${base}/register`, options({ ...body, Challenge_ID: challenge_id, OTP }));
    } finally {
      await (await getPool()).request().input("ID", sql.UniqueIdentifier, challenge_id)
        .query("DELETE FROM dbo.Signup_Challenges WHERE Challenge_ID = @ID");
    }
  };
}
module.exports = { signupFixture };
