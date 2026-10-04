// Uses Playwright to check report API validation, persistence, ownership and editing using temporary or mocked test fixtures.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
const os = require("node:os");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const sql = require("mssql");
const { getPool } = require("../../Connection");
const app = require("../../server");
const { setupDatabase } = require("../../Database/setup");
const { mock } = require("node:test");
const mailer = require("../../Mail/mailer");

(async () => {
  const email = `roadsense-browser-${randomUUID()}@example.com`;
  await setupDatabase();
  let signupCode;
  mock.method(mailer, "sendSignupOtp", async (recipient, code) => {
    assert.equal(recipient, email);
    signupCode = code;
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { createServer } = await import("vite");
  const vite = await createServer({
    root: path.resolve(__dirname, "../../.."),
    configFile: path.resolve(__dirname, "../../../vite.config.js"),
    server: {
      host: "127.0.0.1",
      port: 0,
      strictPort: false,
      proxy: {
        "/api": { target: `http://127.0.0.1:${server.address().port}` },
      },
    },
  });
  await vite.listen();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    permissions: ["geolocation"],
    geolocation: { latitude: 27.7172, longitude: 85.324 },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto(vite.resolvedUrls.local[0]);
    await page
      .getByRole("button", { name: "Add report", exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Signup", exact: true }).click();
    await page
      .getByRole("textbox", { name: "User name", exact: true })
      .fill("Browser Driver");
    await page.getByRole("textbox", { name: "Email address" }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill("password123");
    await page.locator(".signup-btn-submit").click();
    await page.getByLabel("Verification code").waitFor();
    await page.getByLabel("Verification code").fill(signupCode);
    await page.getByRole("button", { name: "Verify & create account" }).click();
    await page.getByRole("button", { name: "Logout", exact: true }).waitFor();
    await page
      .locator(".leaflet-container")
      .dblclick({ position: { x: 430, y: 380 } });
    await page.getByRole("dialog").waitFor();
    await page
      .getByRole("button", { name: "Submit report", exact: true })
      .click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Describe the issue" })
      .waitFor();
    await page.getByRole("button", { name: "Pothole", exact: true }).click();
    await page.getByRole("button", { name: "Flooding", exact: true }).click();
    assert.equal(
      await page
        .getByRole("button", { name: "Pothole", exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    await page.getByRole("button", { name: "High", exact: true }).click();
    await page
      .getByLabel("Description:", { exact: true })
      .fill("Browser report persistence check");
    await page
      .getByRole("button", { name: "Submit report", exact: true })
      .click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Open profile" }).click();
    await page
      .getByText("Browser report persistence check", { exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Edit profile", exact: true }).click();
    await page
      .getByRole("textbox", { name: "User name", exact: true })
      .fill("Updated Browser Driver");
    await page
      .getByRole("button", { name: "Save profile", exact: true })
      .click();
    await page
      .locator(".profile-name")
      .filter({ hasText: "Updated Browser Driver" })
      .waitFor();
    await page.reload();
    await page.getByRole("button", { name: "Logout", exact: true }).waitFor();
    await page.getByRole("button", { name: "Open profile" }).click();
    await page
      .getByText("Browser report persistence check", { exact: true })
      .waitFor();
    assert.equal(
      await page.locator(".profile-name").textContent(),
      "Updated Browser Driver",
    );
    await page.setViewportSize({ width: 390, height: 844 });
    const box = await page.locator(".profile-card").boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390);
    await page.screenshot({
      path: path.join(os.tmpdir(), "roadsense-profile-mobile.png"),
    });
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.locator(".custom-popcard-icon").last().click();
    assert.equal(await page.getByRole("button", { name: "Delete", exact: true }).count(), 0);
    const deletion = await page.evaluate(async () => {
      const token = localStorage.getItem("token");
      const reports = await fetch("/api/reports/mine", { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json());
      return (await fetch(`/api/reports/${reports[0].Report_ID}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } })).status;
    });
    assert.equal(deletion, 404);
    assert.deepEqual(errors, []);
    console.log(
      "Browser checks passed: signup, report validation/create, blocked deletion, profile editing, reload persistence and mobile layout.",
    );
  } catch (error) {
    console.error(
      "Browser page:",
      (await page.locator("body").innerText()).slice(0, 2500),
    );
    console.error("Browser errors:", errors);
    await page.screenshot({
      path: path.join(os.tmpdir(), "roadsense-browser-failure.png"),
    });
    throw error;
  } finally {
    await browser.close();
    await vite.close();
    const pool = await getPool();
    await pool
      .request()
      .input("Email", sql.VarChar(254), email)
      .query(
        "DELETE FROM dbo.Signup_Challenges WHERE Email = @Email; DELETE FROM dbo.Reports WHERE User_ID IN (SELECT User_ID FROM dbo.Users WHERE Email = @Email); DELETE FROM dbo.Users WHERE Email = @Email;",
      );
    await pool.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
