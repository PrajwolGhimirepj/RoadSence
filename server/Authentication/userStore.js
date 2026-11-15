// Implements local JSON accounts and signup challenges using a filesystem lock and atomic file replacement.
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomInt, randomUUID, timingSafeEqual } = require("node:crypto");
const bcrypt = require("bcryptjs");
const { codeHash } = require("./signupOtp");

// Resolve the configured JSON account file or its default server/data location.
function storePath() {
  return (
    process.env.USER_STORE_FILE ||
    path.join(__dirname, "..", "data", "accounts.json")
  );
}
// Create an HTTP-aware account-store error with an optional retry delay.
function problem(status, message, retryAfter) {
  return Object.assign(new Error(message), { status, retryAfter });
}
// Read and validate the JSON account store, returning an empty store if no file exists.
async function readStore() {
  try {
    const data = JSON.parse(await fs.readFile(storePath(), "utf8"));
    if (!Array.isArray(data.users) || !Array.isArray(data.challenges))
      throw new Error("Invalid local account store.");
    return data;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return { users: [], challenges: [], nextID: 1 };
  }
}

// Exclusive filesystem lock protects the read/modify/rename across API processes.
// Lock the account file, apply a change and atomically replace it before releasing the lock.
async function mutate(action) {
  const file = storePath();
  await fs.mkdir(path.dirname(file), { recursive: true });
  let lock;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      lock = await fs.open(`${file}.lock`, "wx");
      break;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      await new Promise(/* Pause briefly before retrying the filesystem lock. */ (resolve) => setTimeout(resolve, 50));
    }
  }
  if (!lock) throw new Error("The local account store is busy. Please retry.");
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    const data = await readStore();
    const result = await action(data);
    await fs.writeFile(temporary, JSON.stringify(data, null, 2), {
      mode: 0o600,
    });
    await fs.rename(temporary, file);
    return result;
  } finally {
    await fs.rm(temporary, { force: true });
    await lock.close();
    await fs.rm(`${file}.lock`, { force: true });
  }
}

// Reserve a random signup code after checking existing accounts and email/IP request limits.
async function issueChallenge(_pool, email, ip) {
  const id = randomUUID();
  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  await mutate(/* Prune old challenges and reserve a new code under the file lock. */ (data) => {
    const now = Date.now();
    data.challenges = data.challenges.filter(/* Keep challenges from the last hour. */ (c) => c.created > now - 3600000);
    if (data.users.some(/* Match existing accounts without regard to email casing. */ (u) => u.Email.trim().toLowerCase() === email))
      throw problem(409, "Email already registered. Please log in.");
    const previous = data.challenges.filter(/* Select earlier challenges for this email. */ (c) => c.email === email);
    const cooldown = Math.ceil(
      (Math.max(0, ...previous.map(/* Read challenge creation times for the resend cooldown. */ (c) => c.created)) + 60000 - now) / 1000,
    );
    if (cooldown > 0)
      throw problem(
        429,
        "Please wait before requesting another code.",
        cooldown,
      );
    if (
      previous.length >= 5 ||
      data.challenges.filter(/* Select challenges requested from this IP address. */ (c) => c.ip === ip).length >= 20
    )
      throw problem(
        429,
        "Too many verification requests. Please try again in an hour.",
        3600,
      );
    data.challenges.push({
      id,
      email,
      ip,
      hash: codeHash(id, email, code),
      created: now,
      expires: now + 600000,
      attempts: 0,
      active: false,
    });
  });
  return { id, code };
}
// Activate the delivered code and invalidate older challenges for the same email.
async function activateChallenge(_pool, id, email) {
  await mutate(/* Activate this challenge and clear older code hashes under the file lock. */ (data) => {
    for (const c of data.challenges.filter(/* Select challenges for the target email. */ (c) => c.email === email)) {
      c.active = c.id === id;
      if (!c.active) c.hash = null;
    }
  });
}
// Check code expiry and attempts, then hash the password and create the verified account.
async function createVerifiedUser(_pool, value, id, code) {
  const result = await mutate(/* Consume a valid code and save the new account under the file lock. */ async (data) => {
    const c = data.challenges.find(
      // Match the active challenge for this ID and email.
      (c) => c.id === id && c.email === value.Email && c.active,
    );
    if (!c || c.expires <= Date.now() || c.attempts >= 5)
      return {
        error:
          "This code has expired or is no longer valid. Request a new code.",
      };
    c.attempts += 1;
    if (
      !timingSafeEqual(
        Buffer.from(c.hash, "hex"),
        Buffer.from(codeHash(id, value.Email, code), "hex"),
      )
    )
      return { error: "Incorrect verification code." };
    if (data.users.some(/* Detect an account regardless of email casing. */ (u) => u.Email.trim().toLowerCase() === value.Email))
      throw problem(409, "Email already registered. Please log in.");
    const user = {
      User_ID: data.nextID++,
      UserName: value.UserName,
      Email: value.Email,
      Password: await bcrypt.hash(value.Password, 10),
      Profile_Image: value.Profile_Image,
      Role: "citizen",
      Account_Store: "json",
    };
    data.users.push(user);
    c.active = false;
    c.hash = null;
    return { user };
  });
  if (result.error) throw problem(400, result.error);
  return result.user;
}
// Find a JSON account by the requested field and value.
async function findUser(field, value) {
  return (await readStore()).users.find(/* Match email addresses without regard to casing. */ (u) =>
    field === "Email"
      ? u.Email.trim().toLowerCase() === value.toLowerCase()
      : u[field] === value,
  );
}
// Update a JSON profile while rejecting email addresses already used by another account.
async function updateUser(id, value) {
  return mutate(/* Save allowed profile fields after checking email uniqueness. */ (data) => {
    const user = data.users.find(/* Match the account being edited. */ (u) => u.User_ID === id);
    if (!user) return null;
    if (data.users.some(/* Detect another account regardless of email casing. */ (u) => u.User_ID !== id && u.Email.trim().toLowerCase() === value.Email))
      throw problem(409, "Email already registered.");
    Object.assign(user, {
      UserName: value.UserName,
      Email: value.Email,
      Profile_Image: value.Profile_Image,
    });
    return user;
  });
}
module.exports = {
  issueChallenge,
  activateChallenge,
  createVerifiedUser,
  findUser,
  updateUser,
};
