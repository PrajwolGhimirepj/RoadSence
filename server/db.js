const sql = require("mssql");

const config = {
  user: "sa",
  password: "6767",
  server: "localhost",
  port: 1433,
  database: "usersdb",
  options: {
    encrypt: true,
    trustServerCertificate: true,
  },
};

const poolPromise = sql.connect(config).catch((err) => {
  console.error("Database connection failed:", err.message);
  throw err;
});

module.exports = { config, poolPromise };
