// Uses Playwright to check map marker tiers, report counts and authentication controls using temporary or mocked test fixtures.
// Fixture-only browser coverage for the latest commit; no external writes.
const assert = require("node:assert/strict");
const path = require("node:path");
const os = require("node:os");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

(async () => {
  const { createServer } = await import("vite");
  const vite = await createServer({ root: path.resolve(__dirname, "../../.."), server: { host: "127.0.0.1", port: 0 } });
  await vite.listen();
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ["geolocation"], geolocation: { latitude: 27.7172, longitude: 85.324 } });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const user = { User_ID: 1, UserName: "Fixture Driver", Email: "driver@example.com", Role: "citizen" };
    const conditions = ["Pothole", "Road Block", "Flooding", "Land Slide", "Construction", "Other"];
    const reports = conditions.map((Condition_Type, index) => ({
      Report_ID: index + 1, User_ID: index === 0 ? 1 : 2, Latitude: 27.7172, Longitude: 85.322 + index * 0.0008,
      Description: `Fixture ${Condition_Type}`, Severity: ["High", "Moderate", "Low"][index % 3], Condition_Type,
      Image_Link: null, Status: index === 2 ? "Verified" : "Pending", Created_At: "2026-10-01T10:00:00Z", Reporter_Count: 3,
    }));
    let rejectLogin = false;
    let blockSeconds = 3600;
    let lastLogin;
    await page.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.hostname !== "127.0.0.1") return route.abort();
      if (!url.pathname.startsWith("/api/")) return route.continue();
      // Return a controlled response for the current test request.
      const send = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
      if (url.pathname === "/api/profile") return send(user);
      if (url.pathname === "/api/login") {
        lastLogin = req.postDataJSON();
        return rejectLogin ? send({ error: "Invalid credentials" }, 401) : send({ token: "fixture-token", user });
      }
      if (url.pathname === "/api/register") {
        assert.equal(req.postDataJSON().Password, " exact password ");
        return send({ token: "fixture-token", user }, 201);
      }
      if (url.pathname === "/api/reports") return send(reports);
      if (url.pathname === "/api/reports/block-status") return send({ blocked: blockSeconds > 0, seconds_left: blockSeconds });
      return send({ error: "Unexpected route" }, 404);
    });
    await page.goto(vite.resolvedUrls.local[0]);
    await page.locator(".ring-official").waitFor();
    assert.equal(await page.locator(".custom-popcard-icon").count(), 6);
    assert.equal(await page.locator(".ring-community").count(), 5);
    await page.locator('.custom-popcard-icon[title^="Road Block"]').click();
    await page.getByText("Community report: not yet verified", { exact: true }).waitFor();
    await page.locator(".leaflet-popup-close-button").click();
    await page.reload();
    await page.locator(".ring-official").waitFor();
    assert.equal(await page.locator(".ring-community").count(), 5);
    await page.getByRole("button", { name: "Signup", exact: true }).click();
    await page.getByLabel("User name", { exact: true }).fill(user.UserName);
    await page.getByLabel("Email address", { exact: true }).fill(user.Email);
    const password = page.getByLabel("Password", { exact: true });
    await password.fill(" exact password ");
    await page.getByRole("button", { name: "Show password", exact: true }).click();
    assert.equal(await password.getAttribute("type"), "text");
    await page.getByRole("button", { name: "Hide password", exact: true }).click();
    assert.equal(await password.getAttribute("type"), "password");
    await password.focus();
    // Headless Chromium does not toggle the host keyboard's Caps Lock state.
    await password.dispatchEvent("keydown", { key: "A", modifierCapsLock: true });
    await page.getByText("Caps Lock is on", { exact: true }).waitFor();
    await password.dispatchEvent("keyup", { key: "A", modifierCapsLock: false });
    await page.getByText("Caps Lock is on", { exact: true }).waitFor({ state: "hidden" });
    await page.getByRole("dialog", { name: "Signup" }).getByRole("button", { name: "Signup", exact: true }).click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.locator(".ring-community").first().waitFor();
    assert.equal(await page.locator(".custom-popcard-icon").count(), 6);
    assert.equal(await page.locator(".ring-community").count(), 4);
    for (const icon of ["pothole", "roadblock", "flooding", "landslide", "construction", "other"]) {
      const img = page.locator(`.popcard-marker-icon > img[src*="/${icon}.png"]`);
      assert.equal(await img.count(), 1);
      await img.evaluate((element) => element.decode());
    }
    await page.locator('.custom-popcard-icon[title^="Road Block"]').click();
    await page.getByText("Community report: not yet verified", { exact: true }).waitFor();
    await page.getByText("Nearby reports by 3 people", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Open profile" }).click();
    await page.getByText("Reporting is paused.", { exact: true }).waitFor();
    await page.screenshot({ path: path.join(os.tmpdir(), "roadsence-latest-map.png") });
    blockSeconds = 2;
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await page.getByRole("button", { name: "Open profile" }).click();
    await page.locator(".report-block-notice").waitFor();
    await page.locator(".report-block-notice").waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await page.waitForFunction(() => document.querySelectorAll(".ring-community").length === 5);
    assert.equal(await page.locator(".custom-popcard-icon").count(), 6);
    await page.getByRole("button", { name: "Signup", exact: true }).click();
    await page.getByRole("button", { name: "Login", exact: true }).click();
    assert.equal(await page.getByLabel("Email address", { exact: true }).inputValue(), user.Email);
    assert.ok(await password.evaluate((element) => element === document.activeElement));
    await password.fill("wrong-password");
    rejectLogin = true;
    await page.getByRole("button", { name: "Login", exact: true }).click();
    await page.locator(".signup-message-error").waitFor();
    assert.equal(await password.inputValue(), "");
    assert.ok(await password.evaluate((element) => element === document.activeElement));
    rejectLogin = false;
    await password.fill(" exact password ");
    await page.getByRole("checkbox", { name: "Remember my email", exact: true }).uncheck();
    await page.setViewportSize({ width: 390, height: 844 });
    const box = await page.locator(".signup-card").boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390);
    await page.screenshot({ path: path.join(os.tmpdir(), "roadsence-latest-login-mobile.png") });
    await page.getByRole("button", { name: "Login", exact: true }).click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    assert.equal(lastLogin.Password, " exact password ");
    assert.equal(await page.evaluate(() => localStorage.getItem("rememberedEmail")), null);
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await page.getByRole("button", { name: "Signup", exact: true }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Signup", exact: true }).click();
    await page.locator(".signup-overlay").click({ position: { x: 2, y: 2 } });
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    assert.deepEqual(errors, []);
    console.log("Latest feature browser checks passed: six icons, tiers, counts, block countdown, auth toggles, Caps Lock, remember email, focus, dismissal and mobile layout.");
  } finally {
    if (browser) await browser.close();
    await vite.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
