const sql = require("mssql");
require("dotenv").config();

const config = {
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  server: process.env.DB_SERVER,
  port: 1433,
  database: process.env.DB_NAME,
  options: {
    encrypt: true,
    trustServerCertificate: true,
  },
};

console.log(config);
const poolPromise = sql.connect(config).catch((err) => {
  console.error("Database connection failed:", err.message);
  throw err;
});

module.exports = { config, poolPromise };
