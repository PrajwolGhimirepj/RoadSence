// Uses Playwright to check map location selection and report-form submission using temporary or mocked test fixtures.
// Fixture-only browser checks: never create reports in the real database.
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
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const user = { User_ID: 1, UserName: "Fixture Driver", Email: "driver@example.com", Role: "citizen" };
    const saved = [];
    await page.addInitScript(() => {
      window.geoMode = "success";
      window.geoCallbacks = [];
      Object.defineProperty(navigator, "geolocation", { value: {
        // Provide a controlled browser location result for the report form.
        watchPosition(success, failure) {
          window.geoCallbacks.push(success);
          if (window.geoMode === "success") setTimeout(() => success({ coords: { latitude: 27.7172, longitude: 85.324, accuracy: 10 } }), 20);
          if (window.geoMode === "denied") setTimeout(() => failure({ code: 1 }), 20);
          return window.geoCallbacks.length;
        },
        // Stub geolocation cleanup for the browser fixture.
        clearWatch() {}, // Deliberately deliver late callbacks to check cancellation.
      } });
    });
    await page.route("**/*", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.hostname !== "127.0.0.1") return route.abort();
      if (!url.pathname.startsWith("/api/")) return route.continue();
      // Return a controlled response for the current test request.
      const send = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
      if (url.pathname === "/api/profile") return send(user);
      if (url.pathname === "/api/login") return send({ user, token: "fixture-token" });
      if (url.pathname === "/api/reports" && req.method() === "POST") {
        const report = { ...req.postDataJSON(), Report_ID: saved.length + 1, User_ID: 1, Status: "Pending" };
        saved.push(report);
        return send(report, 201);
      }
      if (url.pathname === "/api/reports") return send(saved);
      if (url.pathname === "/api/reports/block-status") return send({ blocked: false, seconds_left: 0 });
      return send({ error: "Unexpected fixture route" }, 404);
    });
    await page.goto(vite.resolvedUrls.local[0]);
    // Guests sign in before a report opens, then the original action continues.
    await page.getByRole("button", { name: "Add report", exact: true }).click();
    await page.getByRole("dialog", { name: "Login", exact: true }).waitFor();
    await page.getByLabel("Email address", { exact: true }).fill(user.Email);
    await page.getByLabel("Password", { exact: true }).fill("fixture-password");
    await page.getByRole("dialog", { name: "Login", exact: true }).getByRole("button", { name: "Login", exact: true }).click();
    const form = page.getByRole("dialog", { name: "Report a road issue" });
    await form.waitFor();
    await form.getByText("27.717200, 85.324000", { exact: true }).waitFor();
    assert.equal(saved.length, 0, "Opening a report must not submit it");
    // Complete the browser report form and submit it for validation.
    async function fillAndSubmit(description) {
      await form.getByRole("button", { name: "Pothole", exact: true }).click();
      await form.getByRole("button", { name: "Flooding", exact: true }).click();
      await form.getByRole("button", { name: "High", exact: true }).click();
      await form.getByLabel("Description:", { exact: true }).fill(description);
      await form.getByRole("button", { name: "Submit report", exact: true }).click();
      await form.waitFor({ state: "hidden" });
    }
    await fillAndSubmit("Current location fixture");
    assert.equal(saved[0].Condition_Type, "Pothole, Flooding");
    assert.equal(saved[0].Latitude, 27.7172);
    assert.equal(saved[0].Longitude, 85.324);

    await page.getByRole("button", { name: "Add report", exact: true }).click();
    await form.waitFor();
    await form.getByLabel("Description:", { exact: true }).fill("Keep these details");
    await form.locator(".rfi-location-map").click({ position: { x: 310, y: 70 } });
    const beforeDrag = await form.locator(".rfi-location p").last().textContent();
    const pinBox = await form.locator(".report-location-pin").boundingBox();
    await page.mouse.move(pinBox.x + 14, pinBox.y + 14);
    await page.mouse.down();
    await page.mouse.move(pinBox.x - 25, pinBox.y + 40, { steps: 8 });
    await page.mouse.up();
    assert.notEqual(await form.locator(".rfi-location p").last().textContent(), beforeDrag, "Dragging moves the report pin");
    assert.equal(await form.getByLabel("Description:", { exact: true }).inputValue(), "Keep these details");
    await fillAndSubmit("Adjusted location fixture");
    assert.notEqual(saved[1].Longitude, 85.324, "Submit the adjusted pin");

    // Denied GPS on a phone falls back to a single tap on the main map.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => { window.geoMode = "denied"; });
    await page.getByRole("button", { name: "Add report", exact: true }).click();
    await page.locator(".notification-card").filter({ hasText: "Tap the map" }).waitFor();
    await page.locator(".map-wrapper > .leaflet-container").click({ position: { x: 120, y: 300 } });
    await form.waitFor();
    const box = await form.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390);
    await page.screenshot({ path: path.join(os.tmpdir(), "roadsense-add-report-mobile.png") });
    await form.getByRole("button", { name: "Cancel", exact: true }).click();
    assert.equal(saved.length, 2);

    // Location progress uses the shared notification without extra map buttons.
    await page.evaluate(() => { window.geoMode = "waiting"; });
    await page.getByRole("button", { name: "Add report", exact: true }).click();
    await page.locator('.add-report-action[aria-busy="true"]').waitFor();
    await page.locator(".notification-card").filter({ hasText: "Finding your location" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Cancel location selection" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Choose on map" }).count(), 0);
    assert.equal(await page.locator(".map-report-status").count(), 0);
    // A manual selection stops GPS; late callbacks cannot reopen a cancelled form.
    await page.locator(".map-wrapper > .leaflet-container").click({ position: { x: 120, y: 300 } });
    await form.waitFor();
    await form.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.evaluate(() => window.geoCallbacks.at(-1)({ coords: { latitude: 28, longitude: 84, accuracy: 10 } }));
    assert.equal(await form.count(), 0);

    await page.locator(".map-wrapper > .leaflet-container").dblclick({ position: { x: 130, y: 320 } });
    await form.waitFor();
    await form.getByRole("button", { name: "Cancel", exact: true }).click();
    assert.equal(saved.length, 2);
    // Guest report intent must not open a form after signing in as staff.
    for (const role of ["admin", "personnel"]) {
      await page.getByRole("button", { name: "Logout", exact: true }).click();
      user.Role = role;
      await page.getByRole("button", { name: "Add report", exact: true }).click();
      const login = page.getByRole("dialog", { name: "Login", exact: true });
      await login.getByLabel("Email address", { exact: true }).fill(user.Email);
      await login.getByLabel("Password", { exact: true }).fill("fixture-password");
      await login.getByRole("checkbox", { name: `Login as ${role}`, exact: true }).check();
      await login.getByRole("button", { name: "Login", exact: true }).click();
      await login.waitFor({ state: "hidden" });
      assert.equal(await page.getByRole("button", { name: "Add report", exact: true }).count(), 0);
      await page.locator(".map-wrapper > .leaflet-container").dblclick({ position: { x: 130, y: 320 } });
      await page.evaluate(() => window.geoCallbacks.forEach((callback) => callback({ coords: { latitude: 28, longitude: 84, accuracy: 10 } })));
      assert.equal(await form.count(), 0, `${role} must not open a report form`);
      assert.equal(saved.length, 2, `${role} must not submit reports`);
    }
    assert.deepEqual(errors, []);
    console.log("Add report browser checks passed: citizen submission, GPS, cancellation, mobile layout, double-click and staff submission restrictions.");
  } finally {
    if (browser) await browser.close();
    await vite.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
