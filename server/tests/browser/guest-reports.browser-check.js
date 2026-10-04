// Regression coverage for guest visibility, legacy browser data and logout races.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

(async () => {
  const { createServer } = await import("vite");
  const vite = await createServer({ root: path.resolve(__dirname, "../../.."), server: { host: "127.0.0.1", port: 0 } });
  await vite.listen();
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ permissions: ["geolocation"], geolocation: { latitude: 27.7172, longitude: 85.324 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const user = { User_ID: 1, UserName: "Visibility fixture", Email: "visibility@example.com", Role: "citizen" };
    const reports = ["Verified", "Pending", "Resolved", undefined].map((Status, index) => ({
      Report_ID: index + 1, User_ID: 2, Status, Latitude: 27.7172,
      Longitude: 85.324 + index * 0.001, Condition_Type: "Pothole", Severity: "Low", Description: "Visibility fixture",
    }));
    await page.addInitScript(() => {
      localStorage.setItem("roadConditions", JSON.stringify([
        { id: 999, latitude: 27.7172, longitude: 85.324 },
        { Report_ID: 998, Status: "Verified", Latitude: 27.7172, Longitude: 85.324 },
      ]));
    });
    let delayGuest = false;
    let guestRoute;
    await page.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.hostname !== "127.0.0.1") return route.abort();
      if (!url.pathname.startsWith("/api/")) return route.continue();
      const send = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
      if (url.pathname === "/api/login") return send({ token: "fixture-token", user });
      if (url.pathname === "/api/profile") return send(user);
      if (url.pathname === "/api/reports") {
        if (delayGuest && !request.headers().authorization) {
          guestRoute = route;
          return;
        }
        // Deliberately overbroad response: the UI must also enforce guest visibility.
        return send(reports);
      }
      return send({ error: "Unexpected fixture route" }, 404);
    });
    const assertGuest = async () => {
      await page.locator(".ring-official").waitFor();
      assert.equal(await page.locator(".custom-popcard-icon").count(), 2);
      assert.equal(await page.locator(".ring-community").count(), 0);
      assert.equal(await page.locator(".ring-resolved").count(), 1);
    };
    await page.goto(vite.resolvedUrls.local[0]);
    await assertGuest();
    await page.reload();
    await assertGuest();
    await page.getByRole("button", { name: "Login", exact: true }).click();
    const login = page.getByRole("dialog", { name: "Login", exact: true });
    await login.getByLabel("Email address", { exact: true }).fill(user.Email);
    await login.getByLabel("Password", { exact: true }).fill("fixture-password");
    await login.getByRole("button", { name: "Login", exact: true }).click();
    await page.locator(".ring-community").first().waitFor();
    assert.equal(await page.locator(".custom-popcard-icon").count(), 4);
    await page.locator('.custom-popcard-icon[title$="report 2"]').click();
    await page.getByText("Community report: not yet verified", { exact: true }).waitFor();
    delayGuest = true;
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector(".ring-community") && !document.querySelector(".tag-community"));
    assert.equal(await page.locator(".ring-resolved").count(), 0);
    assert.ok(guestRoute, "Logout must request public reports without a token");
    await guestRoute.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(reports) });
    await assertGuest();
    delayGuest = false;
    await page.reload();
    await assertGuest();
    assert.deepEqual(errors, []);
    console.log("Guest report checks passed: API data, stale local storage, reload, login, delayed logout response and popup removal.");
  } finally {
    if (browser) await browser.close();
    await vite.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
