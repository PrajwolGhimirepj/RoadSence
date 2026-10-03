// Builds the Express API, handles request errors, and starts storage initialization and report cleanup.

const express = require("express");
const cors = require("cors");
const { setupDatabase } = require("./Database/setup");
const { initializeStorage, isFallback } = require("./Authentication/storage");
const { getPool } = require("./Connection");
const { startReportCleanup } = require("./Reports/lifecycle");
const routes = require("./Reports/routes");
const app = express();
app.use(cors());
app.use(
  /* Parse ordinary JSON requests; let image routes apply their larger body limit. */ (
    req,
    res,
    next,
  ) => {
    if (req.path === "/api/images" && req.method === "POST") return next();
    return express.json({ limit: "64kb" })(req, res, next);
  },
);
app.use("/api", routes);
app.use(
  "/api",
  /* Return a JSON not-found response for unmatched API routes. */ (req, res) =>
    res.status(404).json({ error: "API route not found" }),
);
app.use(
  /* Translate validation, SQL and service failures into safe HTTP responses. */ (
    error,
    req,
    res,
    next,
  ) => {
    if (res.headersSent) return next(error);
    if ([400, 401, 403, 404, 409].includes(error.status))
      return res.status(error.status).json({ error: error.message });
    if ([2601, 2627].includes(error.number))
      return res.status(409).json({
        error: "Email already registered",
        errors: { Email: "Email already registered" },
      });
    if (error.number === 547)
      return res.status(400).json({
        error:
          "The user or report data is no longer valid. Please sign in again.",
      });
    if (error.type === "entity.too.large")
      return res
        .status(413)
        .json({ error: "The uploaded image or request is too large." });
    if (error.type === "entity.parse.failed")
      return res.status(400).json({ error: "Invalid JSON request" });
    console.error("API request failed:", error.message);
    return res
      .status(503)
      .json({ error: "The service is unavailable. Please try again." });
  },
);
if (require.main === module) {
  if (!process.env.JWT_SECRET)
    throw new Error(
      "Set JWT_SECRET in server/.env before starting the server.",
    );
  initializeStorage(setupDatabase)
    .then(
      /* Start cleanup and the HTTP listener after account storage initializes. */ () => {
        const stopCleanup = isFallback()
          ? /* Provide a harmless cleanup stop function when SQL features are unavailable. */ () => {}
          : startReportCleanup(getPool);
        const server = app.listen(
          process.env.PORT || 5000,
          /* Report the listening API port. */ () =>
            console.log(`Server running on port ${process.env.PORT || 5000}`),
        );
        server.on("close", stopCleanup);
      },
    )
    .catch(
      /* Report startup failure and set a failing exit code. */ (error) => {
        console.error("Server startup failed:", error.message);
        process.exitCode = 1;
      },
    );
}
module.exports = app;
