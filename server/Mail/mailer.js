// Builds Gmail SMTP transports for signup codes and report decisions, with safe configuration error messages.
const sql = require("mssql");
const nodemailer = require("nodemailer");

// Create a Gmail SMTP transport from configured credentials, or return null when disabled.
function createMailTransport() {
  const user = process.env.MAIL_USER?.trim();
  // Google's displayed app passwords may include spaces between groups.
  const pass = process.env.MAIL_PASS?.replace(/\s/g, "");
  if (!user || !pass) return null;
  return nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

// Convert SMTP errors into useful messages without exposing raw credentials or addresses.
function mailErrorMessage(error) {
  // Do not log raw SMTP errors: they can contain addresses or credentials.
  if (error.code === "EAUTH") {
    if (
      /WebLoginRequired|log in with your web browser/i.test(
        error.response || "",
      )
    ) {
      return "Gmail requires browser sign-in (WebLoginRequired). Sign in to the Google account configured as MAIL_USER, complete any security prompts, then rerun npm run mail:check --prefix server.";
    }
    return "Gmail authentication failed (EAUTH). Set MAIL_USER to the sending account and MAIL_PASS to its Google App Password, then restart the API.";
  }
  if (["ETIMEDOUT", "ECONNECTION", "EDNS", "ESOCKET"].includes(error.code)) {
    return "Cannot connect to Gmail SMTP. Check network access to smtp.gmail.com:465 and TLS settings.";
  }
  if (error.code === "EENVELOPE") {
    return "Gmail rejected the sender or recipient. Check MAIL_USER and the report owner's account email.";
  }
  return "Mail delivery failed. Run npm run mail:check --prefix server to check SMTP configuration; also check the report owner's email and database access.";
}

// Check SMTP connectivity and authentication, then close the transport.
async function verifyMail() {
  const transport = createMailTransport();
  if (!transport) {
    throw new Error(
      "Mail is disabled. Set MAIL_USER and MAIL_PASS in server/.env, then restart the API.",
    );
  }
  try {
    await transport.verify();
  } finally {
    transport.close();
  }
}

// Read the report owner's email from SQL and send the recorded review decision.
async function notifyReporter(pool, report) {
  const transport = createMailTransport();
  if (!transport) {
    console.warn(
      `Report #${report.Report_ID} email skipped: set MAIL_USER and MAIL_PASS in server/.env to enable mail.`,
    );
    return;
  }
  const result = await pool
    .request()
    .input("User_ID", sql.Int, report.User_ID)
    .query("SELECT Email FROM dbo.Users WHERE User_ID = @User_ID");
  const email = result.recordset[0]?.Email?.trim();
  if (!email) {
    console.warn(
      `Report #${report.Report_ID} email skipped: the report owner has no email address.`,
    );
    return;
  }
  const outcome = report.Status === "Resolved"
    ? "You can find it in your dashboard's Resolved section. It will leave the map 24 hours after resolution."
    : report.Status === "Rejected"
      ? "It is no longer shown on the map. You can see the decision in My reports."
      : "It is now shown as a verified road condition on the map.";
  await transport.sendMail({
    from: { name: "RoadSense", address: process.env.MAIL_USER.trim() },
    to: email,
    subject: `RoadSense: report #${report.Report_ID} ${report.Status.toLowerCase()}`,
    text: `Your ${report.Condition_Type} report #${report.Report_ID} has been ${report.Status.toLowerCase()} by road personnel.${report.Master_Report_ID ? `\nIt was handled together with nearby report #${report.Master_Report_ID}.` : ""}\n\n${outcome}`,
  });
}
// Send the signup verification code and its expiry instructions through Gmail.
async function sendSignupOtp(email, code) {
  const transport = createMailTransport();
  if (!transport)
    throw Object.assign(new Error("Signup email is not configured."), {
      code: "EAUTH",
    });
  await transport.sendMail({
    from: { name: "RoadSense", address: process.env.MAIL_USER.trim() },
    to: email,
    subject: "RoadSense: verify your email",
    text: `Your RoadSense signup verification code is: ${code}\n\nThis code expires in 10 minutes. Enter it in the signup window to create your account.\n\nIf you didn't request this code, you can ignore this email.`,
  });
}
module.exports = {
  notifyReporter,
  verifyMail,
  mailErrorMessage,
  sendSignupOtp,
};
