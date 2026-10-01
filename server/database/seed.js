const sql = require("mssql");
const bcrypt = require("bcryptjs");
const { poolPromise } = require("../Connection");

const accounts = [
  { email: "admin@roadsense.com", password: "Admin@12345", role: "admin" },
  { email: "personnel@roadsense.com", password: "Personnel@12345", role: "personnel" },
];

async function seed() {
  const pool = await poolPromise;

  for (const a of accounts) {
    const exists = await pool
      .request()
      .input("email", sql.VarChar(255), a.email)
      .query("SELECT id FROM users WHERE email = @email");

    if (exists.recordset.length) {
      console.log(`${a.email} already exists, skipped`);
      continue;
    }

    const hash = await bcrypt.hash(a.password, 10);

    await pool
      .request()
      .input("email", sql.VarChar(255), a.email)
      .input("password", sql.VarChar(255), hash)
      .input("role", sql.VarChar(20), a.role)
      .query("INSERT INTO users (email, password, role) VALUES (@email, @password, @role)");

    console.log(`${a.role} created: ${a.email}`);
  }
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seeding failed:", err.message);
  process.exit(1);
});