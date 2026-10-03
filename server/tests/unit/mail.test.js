// Checks review and signup mail behavior using mocked SMTP transports with Node assertions and controlled fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const nodemailer = require("nodemailer");
const { notifyReporter, verifyMail, mailErrorMessage, sendSignupOtp } = require("../../Mail/mailer");

test("review notifications are optional and use only the owning account's email", /* Check that review notifications are optional and use only the owning account's email. */ async (t) => {
  const previous = { MAIL_USER: process.env.MAIL_USER, MAIL_PASS: process.env.MAIL_PASS };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.MAIL_USER = "";
  process.env.MAIL_PASS = "";
  const warnings = t.mock.method(console, "warn", () => {});
  const report = { Report_ID: 12, User_ID: 7, Condition_Type: "Pothole", Status: "Verified" };
  await notifyReporter({ /* Fail if disabled mail unexpectedly accesses SQL. */ request() { assert.fail("Unconfigured mail must not query SQL"); } }, report);
  assert.match(warnings.mock.calls[0].arguments[0], /email skipped/);
  await assert.rejects(verifyMail(), /Mail is disabled/);
  await assert.rejects(sendSignupOtp("new@example.com", "012345"), /not configured/);
  process.env.MAIL_USER = "sender@example.com";
  process.env.MAIL_PASS = "test-app-password";
  let sent;
  const transport = t.mock.method(nodemailer, "createTransport", () => ({
    // Capture or simulate outgoing mail without delivering a real message.
    sendMail: async (message) => { sent = message; },
  }));
  const pool = { /* Provide a fake SQL request returning the report owner's email. */ request() { return {
    // Accept fixture SQL parameters and preserve the mock request chain.
    input(key, type, value) { assert.equal(key, "User_ID"); assert.equal(value, 7); return this; },
    // Return controlled SQL results for the test request.
    async query() { return { recordset: [{ Email: "owner@example.com" }] }; },
  }; } };
  await notifyReporter(pool, report);
  assert.equal(sent.to, "owner@example.com");
  assert.match(sent.subject, /#12 verified/);
  assert.match(sent.text, /Pothole/);
  assert.equal(transport.mock.callCount(), 1);
  process.env.MAIL_USER = " sender@example.com ";
  process.env.MAIL_PASS = "abcd efgh ijkl mnop";
  await notifyReporter(pool, report);
  assert.deepEqual(transport.mock.calls[1].arguments[0].auth, {
    user: "sender@example.com", pass: "abcdefghijklmnop",
  });
  assert.deepEqual(sent.from, { name: "RoadSence", address: "sender@example.com" });
  await notifyReporter(pool, { ...report, Status: "Resolved", Master_Report_ID: 10 });
  assert.match(sent.subject, /#12 resolved/);
  assert.match(sent.text, /Resolved section/);
  assert.match(sent.text, /24 hours after resolution/);
  assert.match(sent.text, /nearby report #10/);
  assert.doesNotMatch(sent.text, /now shown as a verified/);
  await sendSignupOtp("new@example.com", "012345");
  assert.equal(sent.to, "new@example.com");
  assert.match(sent.text, /012345/);
  assert.match(sent.text, /10 minutes/);
  const noEmailPool = { /* Provide a fake SQL request with no matching owner email. */ request() { return {
    // Accept fixture SQL parameters and preserve the mock request chain.
    input() { return this; },
    // Return controlled SQL results for the test request.
    async query() { return { recordset: [{ Email: " " }] }; },
  }; } };
  sent = null;
  await notifyReporter(noEmailPool, report);
  assert.equal(sent, null);
  assert.match(warnings.mock.calls.at(-1).arguments[0], /no email address/);
  transport.mock.mockImplementation(() => ({ /* Capture or simulate outgoing mail without delivering a real message. */ sendMail: async () => { throw new Error("SMTP unavailable"); } }));
  await assert.rejects(notifyReporter(pool, report), /SMTP unavailable/);
  await assert.rejects(sendSignupOtp("new@example.com", "012345"), /SMTP unavailable/);

  let closed = 0;
  transport.mock.mockImplementation(() => ({
    // Simulate SMTP verification for success or failure coverage.
    async verify() {},
    // Capture or simulate outgoing mail without delivering a real message.
    sendMail() { assert.fail("SMTP verification must never send mail"); },
    // Record transport closure without opening a real SMTP connection.
    close() { closed += 1; },
  }));
  await verifyMail();
  assert.equal(closed, 1);
  const authError = Object.assign(new Error("private SMTP response"), { code: "EAUTH" });
  transport.mock.mockImplementation(() => ({
    // Simulate SMTP verification for success or failure coverage.
    async verify() { throw authError; },
    // Record transport closure without opening a real SMTP connection.
    close() { closed += 1; },
  }));
  await assert.rejects(verifyMail(), { code: "EAUTH" });
  assert.equal(closed, 2);
  assert.match(mailErrorMessage(authError), /Google App Password/);
  assert.doesNotMatch(mailErrorMessage(authError), /private SMTP response/);
  for (const response of [
    "534-5.7.9 Please log in with your web browser and then try again. private@example.com",
    "534 5.7.9 https://support.google.com/mail/?p=WebLoginRequired private@example.com",
  ]) {
    const message = mailErrorMessage({ code: "EAUTH", response });
    assert.match(message, /browser sign-in/);
    assert.match(message, /mail:check/);
    assert.doesNotMatch(message, /Google App Password|private@example.com/);
  }
  assert.match(mailErrorMessage({ code: "ETIMEDOUT" }), /smtp.gmail.com:465/);
  assert.match(mailErrorMessage({ code: "EENVELOPE" }), /recipient/);
  assert.match(mailErrorMessage(new Error("secret")), /mail:check/);
});
