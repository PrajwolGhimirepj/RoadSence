// Uses Playwright to check personnel/admin tools, review permissions and account deletion using temporary or mocked test fixtures.
// Browser contract checks use fixture API responses: no real accounts, reports or emails.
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
    await context.addInitScript(() => localStorage.setItem("token", "browser-fixture-token"));
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    let user = { User_ID: 1, UserName: "Existing Driver", Email: "driver@example.com", Profile_Image: null, Role: "citizen" };
    let reports = [
      { Report_ID: 10, User_ID: 1, Latitude: 27.7172, Longitude: 85.324, Description: "Original report", Severity: "High", Condition_Type: "Pothole", Image_Link: null, Status: "Pending", Revision: 0, Created_At: "2026-09-30T10:00:00Z", Reviewed_At: null },
      { Report_ID: 11, User_ID: 2, Latitude: 27.7173, Longitude: 85.324, Description: "Nearby report", Severity: "Low", Condition_Type: "Pothole", Image_Link: null, Status: "Pending", Revision: 0, Created_At: null, Reviewed_At: null },
    ];
    reports.push({ ...reports[0], Report_ID: 12, User_ID: 2, Description: "Linked evidence", Master_Report_ID: 10 });
    let accounts = [{ ...user, Role: "admin", Report_Count: 1 }, { User_ID: 2, UserName: "Other Driver", Email: "other@example.com", Role: "citizen", Report_Count: 1 }];
    let denyQueue = false;
    let deletions = 0;
    const requests = [];
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname !== "127.0.0.1") return route.abort();
      if (!url.pathname.startsWith("/api/")) return route.continue();
      const method = route.request().method();
      requests.push({ role: user.Role, path: url.pathname, method });
      // Return a controlled response for the current test request.
      const send = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
      if (url.pathname === "/api/profile") {
        if (method === "PUT") user = { ...user, ...route.request().postDataJSON() };
        return send(user);
      }
      if (url.pathname === "/api/reports") return send(reports.filter((r) => !r.Master_Report_ID && r.Status !== "Rejected"));
      if (url.pathname === "/api/reports/mine") return send(reports.filter((r) => r.User_ID === user.User_ID));
      if (url.pathname === "/api/reports/block-status") return send({ blocked: false, seconds_left: 0 });
      if (["/api/reports/pending", "/api/reports/verified"].includes(url.pathname)) {
        if (denyQueue) return send({ error: "You do not have access to this feature." }, 403);
        const status = url.pathname.endsWith("/verified") ? "Verified" : "Pending";
        return send(reports.filter((r) => r.Status === status && !r.Master_Report_ID).map((r) => ({ ...r, Reporter_Name: "Fixture driver", Duplicate_Count: reports.filter((d) => d.Master_Report_ID === r.Report_ID).length, Duplicates: reports.filter((d) => d.Master_Report_ID === r.Report_ID) })));
      }
      if (/\/api\/reports\/\d+\/status$/.test(url.pathname)) {
        assert.equal(method, "PATCH");
        assert.equal(route.request().headers().authorization, "Bearer browser-fixture-token");
        const id = Number(url.pathname.split("/")[3]);
        const body = route.request().postDataJSON();
        const report = reports.find((r) => r.Report_ID === id);
        assert.equal(body.Revision, report.Revision);
        for (const report of reports.filter((r) => r.Report_ID === id || r.Master_Report_ID === id)) Object.assign(report, { Status: body.Status, Revision: report.Revision + 1, ...(body.Status === "Resolved" ? { Resolved_At: new Date().toISOString() } : { Reviewed_At: "2026-10-01T10:00:00Z" }) });
        return send(report);
      }
      if (url.pathname === "/api/admin/users") return send(accounts);
      if (url.pathname === "/api/admin/users/2" && method === "DELETE") {
        deletions += 1;
        accounts = accounts.filter((u) => u.User_ID !== 2);
        reports = reports.filter((r) => r.User_ID !== 2);
        return route.fulfill({ status: 204 });
      }
      return send({ error: "Unexpected fixture route" }, 404);
    });
    await page.goto(vite.resolvedUrls.local[0]);
    await page.getByRole("button", { name: "Logout", exact: true }).waitFor();
    await page.getByRole("button", { name: "Open profile" }).click();
    await page.getByText("Original report", { exact: true }).waitFor();
    await page.waitForLoadState("networkidle");
    assert.ok(requests.some((r) => r.path === "/api/reports/mine"));
    const blockRequests = requests.filter((r) => r.path === "/api/reports/block-status").length;
    assert.ok(blockRequests > 0);
    assert.ok(!requests.some((r) => ["/api/reports/pending", "/api/admin/users"].includes(r.path)));
    assert.equal(await page.locator(".staff-tools").count(), 0);
    await page.getByRole("button", { name: "Edit profile", exact: true }).click();
    await page.getByRole("textbox", { name: "User name", exact: true }).fill("Updated Driver");
    await page.getByRole("button", { name: "Save profile", exact: true }).click();
    await page.locator(".profile-name").filter({ hasText: "Updated Driver" }).waitFor();
    assert.equal(user.UserName, "Updated Driver");
    await page.waitForLoadState("networkidle");
    assert.equal(requests.filter((r) => r.path === "/api/reports/block-status").length, blockRequests, "Reloading map data must not repeat dashboard block-status requests");

    user.Role = "personnel";
    await page.reload();
    await page.getByRole("button", { name: "Logout", exact: true }).waitFor();
    await page.getByRole("button", { name: "Open profile" }).click();
    await page.getByRole("button", { name: "Pending reports", exact: true }).click();
    const queue = page.getByRole("region", { name: "Report review queue" });
    await queue.getByText("Original report", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Accounts", exact: true }).count(), 0);
    const first = queue.locator(":scope > article").filter({ hasText: "Original report" });
    await first.getByText("1 linked report(s) - review evidence", { exact: true }).click();
    await first.getByText("Linked evidence", { exact: true }).waitFor();
    await first.getByRole("button", { name: "Verify group", exact: true }).click();
    await page.locator(".ring-official").waitFor();
    await queue.getByRole("heading", { name: "Report review queue (1)", exact: true }).waitFor();
    await queue.getByRole("button", { name: "Reject group", exact: true }).click();
    await queue.getByText("No reports waiting for review.", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "My reports", exact: true }).count(), 0);
    assert.ok(!requests.some((r) => r.role === "personnel" && ["/api/reports/mine", "/api/reports/block-status", "/api/admin/users"].includes(r.path)));
    denyQueue = true;
    await queue.getByRole("button", { name: "Refresh", exact: true }).click();
    await queue.getByRole("alert").filter({ hasText: "You do not have access" }).waitFor();
    assert.equal(await queue.getByText("No reports waiting for review.", { exact: true }).count(), 0);
    denyQueue = false;

    await page.getByRole("button", { name: "Verified reports", exact: true }).click();
    const verifiedQueue = page.getByRole("region", { name: "Verified reports", exact: true });
    await verifiedQueue.getByText("Original report", { exact: true }).waitFor();
    await verifiedQueue.getByText("1 linked report(s) - review evidence", { exact: true }).click();
    await verifiedQueue.getByText("Linked evidence", { exact: true }).waitFor();
    assert.equal(await verifiedQueue.getByRole("button", { name: "Reject group", exact: true }).count(), 0);
    await page.setViewportSize({ width: 390, height: 844 });
    const personnelBox = await page.locator(".profile-card").boundingBox();
    assert.ok(personnelBox.x >= 0 && personnelBox.x + personnelBox.width <= 390);
    await page.screenshot({ path: path.join(os.tmpdir(), "roadsense-verified-mobile.png") });
    await verifiedQueue.getByRole("button", { name: "Mark resolved", exact: true }).click();
    await verifiedQueue.getByText("No verified reports awaiting resolution.", { exact: true }).waitFor();
    await page.locator(".ring-resolved").waitFor();
    assert.equal(reports.find((r) => r.Report_ID === 12).Status, "Resolved");
    await page.setViewportSize({ width: 1280, height: 900 });

    user.Role = "citizen";
    await page.reload();
    await page.getByRole("button", { name: "Logout", exact: true }).waitFor();
    await page.getByRole("button", { name: "Open profile" }).click();
    await page.getByText("No active reports. Double-click the map to add one.", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Resolved", exact: true }).click();
    const resolvedHistory = page.getByRole("region", { name: "Resolved reports", exact: true });
    await resolvedHistory.getByText("Original report", { exact: true }).waitFor();
    await resolvedHistory.getByText("Resolved by road personnel", { exact: true }).waitFor();
    assert.equal(await resolvedHistory.getByText("Linked evidence", { exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "Verified reports", exact: true }).count(), 0);

    user.Role = "admin";
    await page.reload();
    await page.getByRole("button", { name: "Logout", exact: true }).waitFor();
    await page.getByRole("button", { name: "Open profile" }).click();
    await page.getByRole("button", { name: "Accounts", exact: true }).click();
    const panel = page.getByRole("region", { name: "Account management" });
    await panel.getByText("Other Driver", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "My reports", exact: true }).count(), 0);
    assert.ok(!requests.some((r) => r.role === "admin" && ["/api/reports/mine", "/api/reports/block-status", "/api/reports/pending"].includes(r.path)));
    assert.equal(await panel.getByRole("button", { name: "Delete account", exact: true }).count(), 1);
    await panel.getByRole("button", { name: "Delete account", exact: true }).click();
    assert.equal(deletions, 0);
    await panel.getByRole("button", { name: "Cancel", exact: true }).click();
    assert.equal(deletions, 0);
    await panel.getByRole("button", { name: "Delete account", exact: true }).click();
    await panel.getByRole("button", { name: "Confirm deletion", exact: true }).click();
    await panel.getByRole("heading", { name: "Accounts (1)", exact: true }).waitFor();
    assert.equal(deletions, 1);
    assert.equal(await page.locator(".custom-popcard-icon").count(), 1);
    await page.setViewportSize({ width: 390, height: 844 });
    const box = await page.locator(".profile-card").boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390, "Staff tools should fit the mobile profile");
    await page.screenshot({ path: path.join(os.tmpdir(), "roadsense-staff-mobile.png") });
    assert.equal(await page.getByRole("button", { name: "Pending reports", exact: true }).count(), 0);
    assert.equal(await queue.count(), 0);
    assert.ok(!requests.some((r) => r.role === "admin" && r.path === "/api/reports/pending"));
    assert.ok(!requests.some((r) => r.role !== "citizen" && ["/api/reports/mine", "/api/reports/block-status"].includes(r.path)));
    assert.deepEqual(errors, []);
    console.log("Browser checks passed: profile editing, role visibility, verify/reject/resolve, linked reports, resolved history, API errors, deletion confirmation, Redux map sync and mobile fit.");
  } finally {
    if (browser) await browser.close();
    await vite.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
