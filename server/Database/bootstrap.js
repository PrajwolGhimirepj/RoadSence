// Connects to the configured database and creates it through SQL Server master only when it is missing.
const sql = require("mssql");
const { config, getPool } = require("../Connection");

// Connect to the database, creating a missing database with a safely quoted identifier.
async function getSetupPool({ databaseConfig = config, connect = getPool, Pool = sql.ConnectionPool } = {}) {
  const name = databaseConfig.database;
  if (typeof name !== "string" || !name.trim() || name.length > 128) {
    throw new Error("Set DB_NAME in server/.env to a database name of 1–128 characters.");
  }

  // Existing databases do not require access to master or creation privileges.
  let connectionError;
  try {
    return await connect();
  } catch (error) {
    if (error.code !== "ELOGIN" && error.number !== 4060) throw error;
    connectionError = error;
  }

  const master = new Pool({ ...databaseConfig, database: "master" });
  try {
    await master.connect();
    const result = await master.request()
      .input("databaseName", sql.NVarChar(128), name)
      .query("SELECT name FROM sys.databases WHERE name = @databaseName");
    if (result.recordset.length) throw connectionError;

    try {
      // Identifiers cannot be bound parameters; escape closing brackets instead.
      // CREATE DATABASE must run outside the table migrations' transactions.
      await master.request().batch(`CREATE DATABASE [${name.replace(/]/g, "]]")}]`);
    } catch (error) {
      // Another setup process may have created the database after our check.
      if (error.number !== 1801) {
        throw new Error(`Could not create database "${name}". The SQL login needs permission to create databases, or an administrator must create it first. SQL Server: ${error.message}`, { cause: error });
      }
    }
  } finally {
    await master.close();
  }
  return connect();
}

module.exports = { getSetupPool };
