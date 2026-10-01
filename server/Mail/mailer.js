const nodemailer = require("nodemailer");
require("dotenv").config();

const configured = process.env.MAIL_USER && process.env.MAIL_PASS;

const transporter = configured
  ? nodemailer.createTransport({
      service: "gmail",
      auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS },
    })
  : null;

async function sendMail(to, subject, text) {
  if (!transporter) {
    console.log(`[email not configured] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return;
  }
  try {
    await transporter.sendMail({
      from: `RoadSense <${process.env.MAIL_USER}>`,
      to,
      subject,
      text,
    });
    console.log("Email sent to", to);
  } catch (err) {
    console.error("Email failed:", err.message);
  }
}

module.exports = { sendMail };