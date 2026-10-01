const { test } = require("node:test");
const assert = require("node:assert/strict");
const nodemailer = require("nodemailer");
const { notifyReporter } = require("../Mail/mailer");

test("review notifications are optional and use only the owning account's email", async (t) => {
  const previous = { MAIL_USER: process.env.MAIL_USER, MAIL_PASS: process.env.MAIL_PASS };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.MAIL_USER = "";
  process.env.MAIL_PASS = "";
  const report = { Report_ID: 12, User_ID: 7, Condition_Type: "Pothole", Status: "Verified" };
  await notifyReporter({ request() { assert.fail("Unconfigured mail must not query SQL"); } }, report);
  process.env.MAIL_USER = "sender@example.com";
  process.env.MAIL_PASS = "test-app-password";
  let sent;
  const transport = t.mock.method(nodemailer, "createTransport", () => ({
    sendMail: async (message) => { sent = message; },
  }));
  const pool = { request() { return {
    input(key, type, value) { assert.equal(key, "User_ID"); assert.equal(value, 7); return this; },
    async query() { return { recordset: [{ Email: "owner@example.com" }] }; },
  }; } };
  await notifyReporter(pool, report);
  assert.equal(sent.to, "owner@example.com");
  assert.match(sent.subject, /#12 verified/);
  assert.match(sent.text, /Pothole/);
  assert.equal(transport.mock.callCount(), 1);
  transport.mock.mockImplementation(() => ({ sendMail: async () => { throw new Error("SMTP unavailable"); } }));
  await assert.rejects(notifyReporter(pool, report), /SMTP unavailable/);
});
