const { spawn } = require("node:child_process");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const children = [];
let stopping = false;

function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}

function start(label, entry, args = []) {
  const child = spawn(process.execPath, [entry, ...args], { cwd: root, stdio: "inherit" });
  children.push(child);
  child.on("error", error => {
    console.error(`${label} failed to start: ${error.message}`);
    stop(1);
  });
  child.on("exit", (code, signal) => {
    if (stopping) return;
    console.error(`${label} stopped (${signal || code}); stopping development servers.`);
    stop(code || 1);
  });
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

start("API", path.join(__dirname, "server.js"));
start("Vite", path.join(root, "node_modules", "vite", "bin", "vite.js"), process.argv.slice(2));
