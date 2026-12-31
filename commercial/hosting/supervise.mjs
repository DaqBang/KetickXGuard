import { spawn } from "node:child_process";

const { NODE_ENV, PORT, ORIGIN, DATABASE_URL, KX_FACTOR_KEY } = process.env;
function valid() {
  if (NODE_ENV !== "production" || ORIGIN !== "https://xguard.ketick.my") return false;
  if (!/^[1-9]\d{3,4}$/.test(PORT) || +PORT < 1024 || +PORT > 65535 || +PORT === 4010)
    return false;
  if (!/^[a-f0-9]{64}$/i.test(KX_FACTOR_KEY) || /^(.)\1+$/.test(KX_FACTOR_KEY))
    return false;
  if (process.env.KX_PASSWORD || process.env.KX_TEST) return false;
  const url = URL.parse(DATABASE_URL);
  return url?.protocol === "postgresql:" && url.username === "kx_runtime" &&
    url.password.length >= 24 && /^[a-z0-9-]+\.railway\.internal$/.test(url.hostname) &&
    url.port === "5432" && /^\/[\w-]+$/.test(url.pathname) && !url.search && !url.hash;
}
if (!valid()) {
  console.error("Invalid production configuration");
  process.exit(1);
}

const children = new Set();
let stopping = false;
let deadline;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill("SIGTERM");
  deadline = setTimeout(() => {
    process.exitCode = 1;
    for (const child of children) child.kill("SIGKILL");
  }, 10000);
  deadline.unref();
}
function launch(name, args, env) {
  const child = spawn(process.execPath, args, { env, stdio: "inherit" });
  children.add(child);
  child.on("error", () => shutdown(1));
  child.once("close", (code, signal) => {
    children.delete(child);
    if (!stopping) {
      console.error(name + " exited unexpectedly");
      shutdown(1);
    } else {
      // Next exits with 128 + SIGTERM (143) after its shutdown handler.
      const expected = signal === "SIGTERM" || code === 0 || (name === "Web" && code === 143);
      if (!expected) process.exitCode = 1;
    }
    if (!children.size) clearTimeout(deadline);
  });
}
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => shutdown(0));
const shared = { NODE_ENV, PATH: process.env.PATH, HOME: process.env.HOME };
launch("API", ["--import", "tsx", "api/main.ts"], {
  ...shared, DATABASE_URL, KX_FACTOR_KEY, ORIGIN,
});
launch("Web", ["node_modules/next/dist/bin/next", "start", "web", "-H", "0.0.0.0", "-p", PORT],
  { ...shared, PORT, NEXT_TELEMETRY_DISABLED: "1" });
