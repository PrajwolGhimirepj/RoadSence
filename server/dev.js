// Starts the API and Vite as child processes and stops both when either exits or a stop signal arrives.
const { spawn } = require("node:child_process");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const children = [];
let stopping = false;

// Stop all running development child processes once and set the launcher exit code.
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
}

// Launch one development process and stop its peers if startup or execution fails.
function start(label, entry, args = []) {
  const child = spawn(process.execPath, [entry, ...args], {
    cwd: root,
    stdio: "inherit",
  });
  children.push(child);
  child.on("error", /* Report a startup failure and stop both development processes. */ (error) => {
    console.error(`${label} failed to start: ${error.message}`);
    stop(1);
  });
  child.on("exit", /* Stop the remaining development process when its peer exits. */ (code, signal) => {
    if (stopping) return;
    console.error(
      `${label} stopped (${signal || code}); stopping development servers.`,
    );
    stop(code || 1);
  });
}

process.on("SIGINT", /* Stop development processes when the terminal is interrupted. */ () => stop(0));
process.on("SIGTERM", /* Stop development processes when termination is requested. */ () => stop(0));

start("API", path.join(__dirname, "./server.js"));
start(
  "Vite",
  path.join(root, "node_modules", "vite", "bin", "vite.js"),
  process.argv.slice(2),
);
