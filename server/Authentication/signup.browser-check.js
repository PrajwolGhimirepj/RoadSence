const assert = require("node:assert/strict");
const { mock } = require("node:test");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const sql = require("mssql");
const { getPool } = require("../Connection");
const { setupDatabase } = require("../Database/setup");
const mailer = require("../Mail/mailer");
const app = require("../server");

(async () => {
  await setupDatabase();
  const pool = await getPool();
  const email = `signup-browser-${randomUUID()}@example.com`;
  let code;
  let sends = 0;
  const mail = mock.method(mailer, "sendSignupOtp", async (recipient, value) => {
    assert.equal(recipient, email);
    code = value;
    sends += 1;
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { createServer } = await import("vite");
  const vite = await createServer({
    root: path.resolve(__dirname, "../.."),
    server: { host: "127.0.0.1", port: 0, proxy: { "/api": { target: `http://127.0.0.1:${server.address().port}` } } },
  });
  await vite.listen();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install();
  const ageRequests = () => pool.request().input("Email", sql.VarChar(254), email)
    .query("UPDATE dbo.Signup_Challenges SET Created_At = DATEADD(MINUTE, -2, SYSUTCDATETIME()) WHERE Email = @Email");
  try {
    await page.goto(vite.resolvedUrls.local[0]);
    await page.getByRole("button", { name: "Signup", exact: true }).click();
    await page.getByLabel("User name", { exact: true }).fill("Signup browser fixture");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(" exact password ");
    // A failed delivery keeps the details step and exposes a retry message.
    mail.mock.mockImplementation(async () => { throw Object.assign(new Error("fixture mail failure"), { code: "EAUTH" }); });
    await page.getByRole("button", { name: "Send verification code" }).click();
    await page.locator(".signup-message-error").filter({ hasText: "couldn't send" }).waitFor();
    assert.equal(await page.getByLabel("Verification code").count(), 0);
    await ageRequests();
    await page.clock.fastForward(61000);
    mail.mock.mockImplementation(async (recipient, value) => { assert.equal(recipient, email); code = value; sends += 1; });
    await page.getByRole("button", { name: "Send verification code" }).click();
    const otp = page.getByLabel("Verification code");
    await otp.waitFor();
    assert.equal(sends, 1);
    assert.ok(await otp.evaluate((element) => element === document.activeElement));
    assert.ok(await page.getByRole("button", { name: /Resend code in/ }).isDisabled());
    const box = await page.locator(".signup-card").boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390);
    const count = (await pool.request().input("Email", sql.VarChar(254), email)
      .query("SELECT COUNT(*) AS N FROM dbo.Users WHERE Email = @Email")).recordset[0].N;
    assert.equal(count, 0);
    await otp.fill(code === "000000" ? "111111" : "000000");
    await page.getByRole("button", { name: "Verify & create account" }).click();
    await page.locator(".signup-message-error").filter({ hasText: "Incorrect verification code" }).waitFor();
    await ageRequests();
    await page.clock.fastForward(61000);
    await page.getByRole("button", { name: "Resend code", exact: true }).click();
    await page.getByRole("button", { name: "Verify & create account" }).waitFor();
    await page.waitForFunction(() => document.querySelector('[name="OTP"]')?.disabled === false);
    assert.equal(sends, 2);
    await otp.fill(code);
    await page.getByRole("button", { name: "Verify & create account" }).click();
    await page.getByRole("button", { name: "Logout", exact: true }).waitFor();
    await page.reload();
    await page.getByRole("button", { name: "Logout", exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log("Signup browser check passed: delivery failure, mobile layout, OTP focus, incorrect code, cooldown, resend, account creation and session persistence. No real mail sent.");
  } finally {
    await browser.close();
    await vite.close();
    await new Promise((resolve) => server.close(resolve));
    await pool.request().input("Email", sql.VarChar(254), email).query(`
      DELETE FROM dbo.Signup_Challenges WHERE Email = @Email;
      DELETE FROM dbo.Users WHERE Email = @Email;`);
    await pool.close();
    mock.restoreAll();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
