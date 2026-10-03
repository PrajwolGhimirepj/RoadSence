// Exercises the live SQL/API flow for report API validation, persistence, ownership and editing using temporary or mocked test fixtures.
// Explicit live SQL integration test. Only unique users/reports created here are removed.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const cloudinary = require("cloudinary").v2;
const sql = require("mssql");
const { getPool } = require("../../Connection");
const { setupDatabase } = require("../../Database/setup");
const app = require("../../server");
const { signupFixture } = require("../helpers/signup-fixture");

test("SQL-backed signup, login, profile, report creation/editing and rejected deletion, image persistence and ownership", /* Check that SQL-backed signup, login, profile, report creation/editing and rejected deletion, image persistence and ownership. */ async (t) => {
  const registerFixture = signupFixture(t);
  await setupDatabase();
  const pool = await getPool();
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const emails = [0, 1].map(
    (index) => `roadsence-test-${randomUUID()}-${index}@example.com`,
  );
  const users = [];
  let uploaded;
  let uploadedPublicId;
  // Send a fixture API request and return its response details for assertions.
  async function request(route, { method = "GET", body, token } = {}) {
    const response = route === "/register" ? await registerFixture(base, body) : await fetch(`${base}${route}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const data = response.status === 204 ? null : await response.json();
    return { status: response.status, data };
  }
  try {
    for (const Email of emails) {
      const result = await request("/register", {
        method: "POST",
        body: { UserName: "Test Driver", Email, Password: " password123 " },
      });
      assert.equal(result.status, 201, JSON.stringify(result.data));
      users.push(result.data);
      assert.equal(result.data.user.Password, undefined);
    }
    const owner = users[0];
    const stranger = users[1];
    const invalidRegistration = await request("/register", {
      method: "POST",
      body: { Email: emails[0], Password: "short" },
    });
    assert.equal(invalidRegistration.status, 400);
    assert.ok(invalidRegistration.data.errors.UserName);
    assert.equal(
      (
        await request("/register", {
          method: "POST",
          body: {
            UserName: "Duplicate",
            Email: emails[0],
            Password: "password123",
          },
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await request("/login", {
          method: "POST",
          body: { Email: emails[0], Password: "password123" },
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await request("/login", {
          method: "POST",
          body: { Email: emails[0].toUpperCase(), Password: " password123 " },
        })
      ).status,
      200,
    );
    assert.equal((await request("/profile")).status, 401);
    const photo =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFEcAAAAASUVORK5CYII=";
    const upload = await request("/images", {
      method: "POST",
      body: { image: photo },
      token: owner.token,
    });
    assert.equal(upload.status, 201);
    uploaded = upload.data.Image_Link;
    uploadedPublicId = upload.data.Public_ID;
    const image = await fetch(uploaded);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get("content-type"), "image/png");
    assert.equal(
      (
        await request("/images", {
          method: "POST",
          body: { image: "data:image/png;base64,AAAA" },
          token: owner.token,
        })
      ).status,
      400,
    );
    const updatedProfile = await request("/profile", {
      method: "PUT",
      token: owner.token,
      body: {
        User_ID: stranger.user.User_ID,
        UserName: "Updated Driver",
        Email: emails[0],
        Profile_Image: uploaded,
      },
    });
    assert.equal(updatedProfile.status, 200);
    assert.equal(updatedProfile.data.User_ID, owner.user.User_ID);
    assert.equal(updatedProfile.data.Profile_Image, uploaded);
    assert.equal(
      (await request("/profile", { token: stranger.token })).data.UserName,
      "Test Driver",
    );
    assert.equal(
      (
        await request("/profile", {
          method: "PUT",
          token: owner.token,
          body: { UserName: "Driver", Email: emails[1] },
        })
      ).status,
      409,
    );
    const body = {
      User_ID: stranger.user.User_ID,
      Latitude: -61.7172,
      Longitude: -153.324,
      Description: "Integration test pothole",
      Severity: "High",
      Condition_Type: "Pothole",
      Image_Link: uploaded,
    };
    assert.equal(
      (await request("/reports", { method: "POST", body })).status,
      401,
    );
    assert.equal(
      (
        await request("/reports", {
          method: "POST",
          body: { ...body, Latitude: 91 },
          token: owner.token,
        })
      ).status,
      400,
    );
    const created = await request("/reports", {
      method: "POST",
      body,
      token: owner.token,
    });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    assert.equal(created.data.User_ID, owner.user.User_ID);
    const id = created.data.Report_ID;
    assert.ok(
      (await request("/reports", { token: owner.token })).data.some(
        (report) => report.Report_ID === id,
      ),
    );
    assert.ok(
      (await request("/reports/mine", { token: owner.token })).data.some(
        (report) => report.Report_ID === id,
      ),
    );
    assert.equal(
      (await request("/reports/mine", { token: stranger.token })).data.length,
      0,
    );
    assert.equal(
      (await request("/reports/mine/", { token: stranger.token })).data.length,
      0,
    );
    assert.equal(
      (
        await request(`/reports/${id}`, {
          method: "PUT",
          body,
          token: stranger.token,
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await request(`/reports/${id}`, {
          method: "DELETE",
          token: stranger.token,
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await request("/reports/1oops", {
          method: "DELETE",
          token: owner.token,
        })
      ).status,
      404,
    );
    const updated = await request(`/reports/${id}`, {
      method: "PUT",
      body: { ...body, Severity: "Low", Description: "Updated report" },
      token: owner.token,
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.Severity, "Low");
    assert.equal(updated.data.Created_At, created.data.Created_At, "Edits retain the original submission time");
    const row = (
      await pool
        .request()
        .input("id", sql.Int, id)
        .query("SELECT * FROM dbo.Reports WHERE Report_ID = @id")
    ).recordset[0];
    assert.equal(row.Description, "Updated report");
    assert.equal(row.Image_Link, uploaded);
    await setupDatabase();
    assert.equal(
      (await request("/profile", { token: owner.token })).data.UserName,
      "Updated Driver",
    );
    assert.equal(
      (
        await request(`/reports/${id}`, {
          method: "DELETE",
          token: owner.token,
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await request(`/reports/${id}`, {
          method: "DELETE",
          token: owner.token,
        })
      ).status,
      404,
    );
    assert.equal(
      (await request("/reports/mine", { token: owner.token })).data.length,
      1,
    );
  } finally {
    for (const Email of emails) {
      await pool
        .request()
        .input("Email", sql.VarChar(254), Email)
        .query(
          "DELETE FROM dbo.Reports WHERE User_ID IN (SELECT User_ID FROM dbo.Users WHERE Email = @Email); DELETE FROM dbo.Users WHERE Email = @Email;",
        );
    }
    if (uploadedPublicId)
      await cloudinary.uploader.destroy(uploadedPublicId, {
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET,
        invalidate: true,
      });
    await new Promise((resolve) => server.close(resolve));
    await pool.close();
  }
});
