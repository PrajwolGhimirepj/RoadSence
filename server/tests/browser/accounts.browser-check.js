// Uses Playwright to check account roles, seeded staff access and session permissions using temporary or mocked test fixtures.
// Read-only check of the explicitly seeded testing accounts through the real API.
const assert = require("node:assert/strict");
const path = require("node:path");
const os = require("node:os");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const { getPool } = require("../../Connection");
const app = require("../../server");

(async () => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const { createServer } = await import("vite");
  const vite = await createServer({
    root: path.resolve(__dirname, "../../.."),
    server: {
      host: "127.0.0.1",
      port: 0,
      proxy: {
        "/api": { target: `http://127.0.0.1:${server.address().port}` },
      },
    },
  });
  let browser;
  try {
    await vite.listen();
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      permissions: ["geolocation"],
      geolocation: { latitude: 27.7172, longitude: 85.324 },
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", (route) =>
      new URL(route.request().url()).hostname === "127.0.0.1"
        ? route.continue()
        : route.abort(),
    );
    for (const [email, password, role] of [
      ["admin@gmail.com", "admin@gmail.com4545", "admin"],
      ["personal1@gmail.com", "personal4545", "personnel"],
      ["personal2@gmail.com", "personal4545", "personnel"],
    ]) {
      await page.goto(vite.resolvedUrls.local[0]);
      await page.getByRole("button", { name: "Signup", exact: true }).click();
      await page.getByRole("dialog").getByRole("button", { name: "Login", exact: true }).click();
      const admin = page.getByRole("checkbox", {
        name: "Login as admin",
        exact: true,
      });
      const personnel = page.getByRole("checkbox", {
        name: "Login as personnel",
        exact: true,
      });
      assert.equal(await admin.isChecked(), false);
      assert.equal(await personnel.isChecked(), false);
      await admin.check();
      await personnel.check();
      assert.equal(await admin.isChecked(), false);
      await admin.check();
      assert.equal(await personnel.isChecked(), false);
      await admin.uncheck();
      await page
        .getByRole("textbox", { name: "Email address", exact: true })
        .fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      const failed = page.waitForResponse((response) =>
        response.url().endsWith("/api/login"),
      );
      await page.getByRole("dialog").getByRole("button", { name: "Login", exact: true }).click();
      assert.equal((await failed).status(), 401);
      await page.locator(".signup-message-error").waitFor();
      assert.equal(
        await page.getByLabel("Password", { exact: true }).inputValue(),
        "",
      );
      await page.getByLabel("Password", { exact: true }).fill(password);
      const checkbox = role === "admin" ? admin : personnel;
      await checkbox.focus();
      await page.keyboard.press("Space");
      assert.equal(await checkbox.isChecked(), true);
      if (role === "admin") {
        await page.setViewportSize({ width: 390, height: 844 });
        const box = await page.locator(".signup-card").boundingBox();
        assert.ok(
          box.x >= 0 && box.x + box.width <= 390,
          "Login must fit mobile width",
        );
        await page.screenshot({
          path: path.join(os.tmpdir(), "roadsense-staff-login-mobile.png"),
        });
      }
      const success = page.waitForResponse((response) =>
        response.url().endsWith("/api/login"),
      );
      await page.getByRole("dialog").getByRole("button", { name: "Login", exact: true }).click();
      const response = await success;
      assert.equal(response.status(), 200);
      assert.equal((await response.json()).user.Role, role);
      await page.getByRole("button", { name: "Logout", exact: true }).waitFor();
      await page
        .getByRole("button", { name: "Open profile", exact: true })
        .click();
      await page
        .getByRole("button", { name: role === "admin" ? "Accounts" : "Pending reports", exact: true })
        .waitFor();
      assert.equal(
        await page.getByRole("button", { name: "Pending reports", exact: true }).count(),
        role === "personnel" ? 1 : 0,
      );
      assert.equal(
        await page
          .getByRole("button", { name: "Accounts", exact: true })
          .count(),
        role === "admin" ? 1 : 0,
      );
      await page.reload();
      await page.getByRole("button", { name: "Logout", exact: true }).waitFor();
      assert.equal(
        await page.evaluate(
          () => JSON.parse(localStorage.getItem("userinfo")).Role,
        ),
        role,
      );
      await page.getByRole("button", { name: "Logout", exact: true }).click();
    }
    assert.deepEqual(errors, []);
    console.log(
      "Real account browser checks passed: all three logins, exclusive checkboxes, keyboard, wrong account type, permissions, reload and mobile layout.",
    );
  } finally {
    if (browser) await browser.close();
    await vite.close();
    await new Promise((resolve) => server.close(resolve));
    await (await getPool()).close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
