// Coordinates signup validation, verification emails and account creation using the active account store.
const { getPool } = require("../Connection");
const { generateSessionToken } = require("./session");
const mailer = require("../Mail/mailer");
const { isFallback } = require("./storage");
// Select the signup challenge implementation for the current account store.
const otpStorage = () =>
  isFallback() ? require("./userStore") : require("./signupOtp");

// Translate expected verification errors into HTTP status, message and retry information.
function verificationError(res, error) {
  if (![400, 409, 429].includes(error.status)) throw error;
  if (error.retryAfter) res.set("Retry-After", String(error.retryAfter));
  return res
    .status(error.status)
    .json({ error: error.message, retry_after: error.retryAfter });
}

// Validate signup details, reserve a code, email it and activate the delivered challenge.
async function requestSignupOtp(req, res) {
  const { validateUser } = await import("../../shared/schema.mjs");
  const { value, errors } = validateUser(req.body, { registration: true });
  if (Object.keys(errors).length)
    return res.status(400).json({ error: Object.values(errors)[0], errors });
  const pool = isFallback() ? null : await getPool();
  let challenge;
  try {
    challenge = await otpStorage().issueChallenge(
      pool,
      value.Email,
      req.ip || "unknown",
    );
  } catch (error) {
    return verificationError(res, error);
  }
  try {
    await mailer.sendSignupOtp(value.Email, challenge.code);
  } catch (error) {
    console.error(
      `Signup verification email failed: ${mailer.mailErrorMessage(error)}`,
    );
    res.set("Retry-After", "60");
    return res
      .status(503)
      .json({
        error:
          "We couldn't send your verification email. Please try again later.",
        retry_after: 60,
      });
  }
  await otpStorage().activateChallenge(pool, challenge.id, value.Email);
  return res
    .status(202)
    .json({ challenge_id: challenge.id, expires_in: 600, retry_after: 60 });
}

// Validate signup details and the verification code before creating an account and session.
async function registerUser(req, res) {
  const { validateUser } = await import("../../shared/schema.mjs");
  const { value, errors } = validateUser(req.body, { registration: true });
  if (Object.keys(errors).length)
    return res.status(400).json({ error: Object.values(errors)[0], errors });
  const { Challenge_ID, OTP } = req.body;
  if (
    typeof Challenge_ID !== "string" ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
      Challenge_ID,
    ) ||
    typeof OTP !== "string" ||
    !/^\d{6}$/.test(OTP)
  ) {
    return res
      .status(400)
      .json({
        error:
          "Verify your email with the six-digit code before creating your account.",
        errors: { OTP: "Enter the six-digit verification code." },
      });
  }
  try {
    const user = await otpStorage().createVerifiedUser(
      isFallback() ? null : await getPool(),
      value,
      Challenge_ID.toLowerCase(),
      OTP,
    );
    return res.status(201).json(generateSessionToken(user));
  } catch (error) {
    return verificationError(res, error);
  }
}
module.exports = { registerUser, requestSignupOtp };
