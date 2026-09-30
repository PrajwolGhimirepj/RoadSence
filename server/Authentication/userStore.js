const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");

const storePath =
  process.env.USER_STORE_FILE || path.join(__dirname, "..", "users.json");

function ensureStoreFile() {
  if (!fs.existsSync(storePath)) {
    fs.writeFileSync(storePath, JSON.stringify({ users: [] }, null, 2));
  }
}

function readUserStore() {
  ensureStoreFile();
  return JSON.parse(fs.readFileSync(storePath, "utf8"));
}

function writeUserStore(store) {
  ensureStoreFile();
  fs.writeFileSync(storePath, JSON.stringify(store, null, 2));
}

async function registerUserFallback(email, password) {
  const store = readUserStore();
  const existingUser = store.users.find((user) => user.email === email);

  if (existingUser) {
    return { exists: true, user: existingUser };
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const newUser = {
    id: Date.now().toString(),
    email,
    password: hashedPassword,
  };

  store.users.push(newUser);
  writeUserStore(store);

  return { exists: false, user: newUser };
}

async function loginUserFallback(email, password) {
  const store = readUserStore();
  const existingUser = store.users.find((user) => user.email === email);

  if (!existingUser) {
    return null;
  }

  const isPasswordValid = await bcrypt.compare(password, existingUser.password);

  if (!isPasswordValid) {
    return null;
  }

  return {
    id: existingUser.id,
    email: existingUser.email,
  };
}

module.exports = {
  registerUserFallback,
  loginUserFallback,
  storePath,
};
