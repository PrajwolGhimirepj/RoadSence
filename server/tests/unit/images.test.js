// Checks image validation, Cloudinary requests and browser upload helpers with Node assertions and controlled fixtures.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { generateSessionToken } = require("../../Authentication/session");
const cloudinary = require("cloudinary").v2;
const app = require("../../server");

const photo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aFEcAAAAASUVORK5CYII=";
const imageUrl = "https://res.cloudinary.com/test/image/upload/v1/roadsense/reports/test.png";

test("authenticated Cloudinary uploads validate files, separate purposes and handle failures", /* Check that authenticated Cloudinary uploads validate files, separate purposes and handle failures. */ async (t) => {
  const settings = {
    JWT_SECRET: "image-test-secret",
    CLOUDINARY_CLOUD_NAME: "test-cloud",
    CLOUDINARY_API_KEY: "test-key",
    CLOUDINARY_API_SECRET: "test-secret",
  };
  const previous = Object.fromEntries(Object.keys(settings).map((key) => [key, process.env[key]]));
  Object.assign(process.env, settings);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const upload = t.mock.method(cloudinary.uploader, "upload", async () => ({
    secure_url: imageUrl, public_id: "roadsense/reports/test",
  }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  t.mock.method(require("../../Authentication/accounts"), "findActiveAccount", async () => ({ User_ID: 1, Role: "citizen" }));
  const token = generateSessionToken({ User_ID: 1 }).token;
  // Return a controlled response for the current test request.
  async function send(body, authenticated = true) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/images`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(authenticated ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  }

  assert.equal((await send({ image: photo }, false)).status, 401);
  for (const body of [
    {}, { image: {} }, { image: "https://example.com/image.png" },
    { image: "data:image/svg+xml;base64,AAAA" },
    { image: "data:image/png;base64,AAAA" },
    { image: photo, purpose: "../../other" },
  ]) assert.equal((await send(body)).status, 400);
  const oversized = Buffer.alloc(5 * 1024 * 1024 + 1).toString("base64");
  assert.equal((await send({ image: `data:image/png;base64,${oversized}` })).status, 413);
  assert.equal(upload.mock.callCount(), 0);

  for (const purpose of ["profile", "report", undefined]) {
    const result = await send({ image: photo, purpose });
    assert.equal(result.status, 201);
    assert.equal(result.data.Image_Link, imageUrl);
    const [file, options] = upload.mock.calls.at(-1).arguments;
    assert.equal(file, photo);
    assert.equal(options.folder, `roadsense/${purpose === "profile" ? "profiles" : "reports"}`);
    assert.equal(options.api_secret, settings.CLOUDINARY_API_SECRET);
    assert.equal(options.resource_type, "image");
    assert.equal(options.overwrite, false);
  }

  delete process.env.CLOUDINARY_API_SECRET;
  assert.equal((await send({ image: photo })).status, 503);
  assert.equal(upload.mock.callCount(), 3);
  process.env.CLOUDINARY_API_SECRET = settings.CLOUDINARY_API_SECRET;
  upload.mock.mockImplementation(async () => { throw new Error("sensitive-provider-details"); });
  const failure = await send({ image: photo });
  assert.equal(failure.status, 502);
  assert.equal(failure.data.error, "Image upload failed. Please try again.");
});

test("browser upload helper sends purpose and preserves existing image URLs", /* Check that browser upload helper sends purpose and preserves existing image URLs. */ async (t) => {
  const { persistImage } = await import("../../Reports/client/api.mjs");
  const requests = t.mock.method(globalThis, "fetch", async () => ({
    ok: true, status: 201, /* Return or record the JSON payload used by the test response. */ json: async () => ({ Image_Link: imageUrl }),
  }));
  assert.equal(await persistImage(null, "token"), null);
  assert.equal(await persistImage(imageUrl, "token"), imageUrl);
  assert.equal(requests.mock.callCount(), 0);
  for (const purpose of ["profile", "report"]) {
    assert.equal(await persistImage(photo, "token", purpose), imageUrl);
    const [url, options] = requests.mock.calls.at(-1).arguments;
    assert.equal(url, "/api/images");
    assert.equal(options.headers.Authorization, "Bearer token");
    assert.deepEqual(JSON.parse(options.body), { image: photo, purpose });
  }
});
