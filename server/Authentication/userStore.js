const fs = require("node:fs/promises");
const path = require("node:path");
const { randomInt, randomUUID, timingSafeEqual } = require("node:crypto");
const bcrypt = require("bcryptjs");
const { codeHash } = require("./signupOtp");

function storePath() { return process.env.USER_STORE_FILE || path.join(__dirname, "..", "data", "accounts.json"); }
function problem(status, message, retryAfter) { return Object.assign(new Error(message), { status, retryAfter }); }
async function readStore() {
  try {
    const data = JSON.parse(await fs.readFile(storePath(), "utf8"));
    if (!Array.isArray(data.users) || !Array.isArray(data.challenges)) throw new Error("Invalid local account store.");
    return data;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return { users: [], challenges: [], nextID: 1 };
  }
}

// Exclusive filesystem lock protects the read/modify/rename across API processes.
async function mutate(action) {
  const file = storePath();
  await fs.mkdir(path.dirname(file), { recursive: true });
  let lock;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try { lock = await fs.open(`${file}.lock`, "wx"); break; }
    catch (error) {
      if (error.code !== "EEXIST") throw error;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  if (!lock) throw new Error("The local account store is busy. Please retry.");
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    const data = await readStore();
    const result = await action(data);
    await fs.writeFile(temporary, JSON.stringify(data, null, 2), { mode: 0o600 });
    await fs.rename(temporary, file);
    return result;
  } finally {
    await fs.rm(temporary, { force: true });
    await lock.close();
    await fs.rm(`${file}.lock`, { force: true });
  }
}

async function issueChallenge(_pool, email, ip) {
  const id = randomUUID();
  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  await mutate((data) => {
    const now = Date.now();
    data.challenges = data.challenges.filter((c) => c.created > now - 3600000);
    if (data.users.some((u) => u.Email === email)) throw problem(409, "Email already registered. Please log in.");
    const previous = data.challenges.filter((c) => c.email === email);
    const cooldown = Math.ceil((Math.max(0, ...previous.map((c) => c.created)) + 60000 - now) / 1000);
    if (cooldown > 0) throw problem(429, "Please wait before requesting another code.", cooldown);
    if (previous.length >= 5 || data.challenges.filter((c) => c.ip === ip).length >= 20)
      throw problem(429, "Too many verification requests. Please try again in an hour.", 3600);
    data.challenges.push({ id, email, ip, hash: codeHash(id, email, code), created: now, expires: now + 600000, attempts: 0, active: false });
  });
  return { id, code };
}
async function activateChallenge(_pool, id, email) {
  await mutate((data) => {
    for (const c of data.challenges.filter((c) => c.email === email)) {
      c.active = c.id === id;
      if (!c.active) c.hash = null;
    }
  });
}
async function createVerifiedUser(_pool, value, id, code) {
  const result = await mutate(async (data) => {
    const c = data.challenges.find((c) => c.id === id && c.email === value.Email && c.active);
    if (!c || c.expires <= Date.now() || c.attempts >= 5)
      return { error: "This code has expired or is no longer valid. Request a new code." };
    c.attempts += 1;
    if (!timingSafeEqual(Buffer.from(c.hash, "hex"), Buffer.from(codeHash(id, value.Email, code), "hex")))
      return { error: "Incorrect verification code." };
    if (data.users.some((u) => u.Email === value.Email)) throw problem(409, "Email already registered. Please log in.");
    const user = { User_ID: data.nextID++, UserName: value.UserName, Email: value.Email,
      Password: await bcrypt.hash(value.Password, 10), Profile_Image: value.Profile_Image,
      Role: "citizen", Permission_Level: 0, Account_Store: "json" };
    data.users.push(user);
    c.active = false;
    c.hash = null;
    return { user };
  });
  if (result.error) throw problem(400, result.error);
  return result.user;
}
async function findUser(field, value) { return (await readStore()).users.find((u) => u[field] === value); }
async function updateUser(id, value) {
  return mutate((data) => {
    const user = data.users.find((u) => u.User_ID === id);
    if (!user) return null;
    if (data.users.some((u) => u.User_ID !== id && u.Email === value.Email)) throw problem(409, "Email already registered.");
    Object.assign(user, { UserName: value.UserName, Email: value.Email, Profile_Image: value.Profile_Image });
    return user;
  });
}
module.exports = { issueChallenge, activateChallenge, createVerifiedUser, findUser, updateUser };
