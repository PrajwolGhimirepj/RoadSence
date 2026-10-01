const sql = require("mssql");
const nodemailer = require("nodemailer");

async function notifyReporter(pool, report) {
  if (!process.env.MAIL_USER || !process.env.MAIL_PASS) return;
  const result = await pool.request().input("User_ID", sql.Int, report.User_ID)
    .query("SELECT Email FROM dbo.Users WHERE User_ID = @User_ID");
  if (!result.recordset[0]) return;
  const transport = nodemailer.createTransport({
    service: "gmail",
    auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS },
    connectionTimeout: 10000,
    socketTimeout: 15000,
  });
  await transport.sendMail({
    from: `RoadSence <${process.env.MAIL_USER}>`,
    to: result.recordset[0].Email,
    subject: `RoadSence: report #${report.Report_ID} ${report.Status.toLowerCase()}`,
    text: `Your ${report.Condition_Type} report #${report.Report_ID} has been ${report.Status.toLowerCase()} by road personnel.\n\nOpen RoadSence to see its review status.`,
  });
}
module.exports = { notifyReporter };
