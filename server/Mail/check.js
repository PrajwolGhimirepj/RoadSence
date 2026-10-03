// Checks configured Gmail SMTP connectivity and authentication without sending a message.
const path = require("node:path");
require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });
const { verifyMail, mailErrorMessage } = require("./mailer");

verifyMail().then(/* Report successful SMTP authentication without claiming inbox delivery. */ () => {
  console.log("Gmail SMTP connection and authentication succeeded. No email was sent; inbox delivery has not been tested.");
}).catch(/* Print a safe SMTP failure message and set a failing exit code. */ (error) => {
  console.error(process.env.MAIL_USER?.trim() && process.env.MAIL_PASS?.trim()
    ? mailErrorMessage(error)
    : "Mail is disabled. Set MAIL_USER and MAIL_PASS in server/.env, then restart the API.");
  process.exitCode = 1;
});
