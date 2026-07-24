const sql = require("mssql");
const config = require("./db");

async function insertUser() {
  try {
    await sql.connect(config);

    await sql.query(`
      INSERT INTO users (email,password) VALUES ('prajwol@gmail.com','4545')
    `);

    console.log("shii worked");
  } catch (err) {
    console.error(err);
  } finally {
    await sql.close();
  }
}

insertUser();
