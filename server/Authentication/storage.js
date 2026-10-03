// Chooses SQL or local JSON account storage, falling back only when database connectivity fails.
let fallback = false;
// Report whether account requests should use the local JSON store.
function isFallback() {
  return process.env.AUTH_STORE === "json" || fallback;
}
// Initialize SQL storage and switch to JSON only for permitted connection failures.
async function initializeStorage(setupDatabase) {
  if (isFallback()) return;
  try {
    await setupDatabase();
  } catch (error) {
    const connectionFailure =
      [
        "ESOCKET",
        "ETIMEOUT",
        "ELOGIN",
        "ECONNCLOSED",
        "ENOTOPEN",
        "EINSTLOOKUP",
      ].includes(error.code) ||
      /Set DB_NAME|config.server.*required/.test(error.message);
    if (process.env.ALLOW_JSON_FALLBACK === "false" || !connectionFailure)
      throw error;
    fallback = true;
    console.warn(
      "SQL is unavailable. Using local JSON accounts; reports and staff tools are unavailable. Restart after restoring SQL to reconnect.",
    );
  }
}
module.exports = { isFallback, initializeStorage };
