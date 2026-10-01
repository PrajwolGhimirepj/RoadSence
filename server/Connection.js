const path = require("node:path");
const sql = require("mssql");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });
const config = {
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER, port: Number(process.env.DB_PORT || 1433),
  database: process.env.DB_NAME, connectionTimeout: 10000,
  options: { encrypt: process.env.DB_ENCRYPT !== "false", trustServerCertificate: process.env.DB_TRUST_CERTIFICATE !== "false" },
};
let connection;
function getPool() {
  if (!connection) connection = new sql.ConnectionPool(config).connect().catch((error) => { connection = null; throw error; });
  return connection;
}
module.exports = { config, getPool };
