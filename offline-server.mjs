// Serves the built app (dist/) from this computer. Works with no internet connection.
// Uses only Node's built-in modules — no npm packages needed.
// Run:  node offline-server.mjs --open  (or double-click "Start ASL Translator.bat")
//
// It listens on http://localhost:3000 because the browser only allows USB (Web Serial)
// on localhost or https, and Firebase sign-in is set up for "localhost".
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const PORT = Number(process.env.PORT) || 3000;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), 'dist');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

async function fileFor(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split('?')[0])).replace(/^([/\\])+/, '');
  const full = join(ROOT, clean);
  if (!full.startsWith(ROOT + sep) && full !== ROOT) return null; // block ../ escapes
  try {
    if ((await stat(full)).isFile()) return full;
  } catch {}
  return join(ROOT, 'index.html'); // single-page app: unknown paths load the app
}

async function handle(req, res) {
  try {
    const file = await fileFor(req.url || "/");
    if (!file) {
      res.writeHead(403).end();
      return;
    }
    const body = await readFile(file);
    res.writeHead(200, {
      "Content-Type": TYPES[extname(file).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-cache",
    });
    res.end(body);
  } catch (err) {
    res.writeHead(500).end("Server error: " + err.message);
  }
}

const URL_TO_OPEN = `http://localhost:${PORT}`;

// Opens the app in the browser chosen by the launcher (ASL_BROWSER), only once the
// server is actually listening, so the page never shows "localhost refused to connect".
function openBrowser() {
  if (!process.argv.includes("--open")) return;
  const browser = process.env.ASL_BROWSER;
  const [cmd, args] = browser ? [browser, [URL_TO_OPEN]] : ["cmd.exe", ["/c", "start", "", URL_TO_OPEN]];
  const child = spawn(cmd, args, { detached: true, stdio: "ignore", windowsHide: true });
  child.on("error", () => console.log(`Open ${URL_TO_OPEN} in Chrome or Edge.`));
  child.unref();
}

// "localhost" can mean 127.0.0.1 (IPv4) or ::1 (IPv6) depending on the browser, so listen
// on both. Both are loopback-only: nothing outside this computer can connect.
function listen(host) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handle);
    server.once("error", reject);
    server.listen(PORT, host, () => resolve(server));
  });
}

const results = await Promise.allSettled([listen("127.0.0.1"), listen("::1")]);
const failures = results.filter((r) => r.status === "rejected").map((r) => r.reason);

if (failures.some((e) => e.code === "EADDRINUSE")) {
  console.log(`Port ${PORT} is already in use, so the app is probably already running.`);
  console.log(`Opening ${URL_TO_OPEN} ...`);
  openBrowser();
  process.exit(0);
}
if (results[0].status === "rejected") {
  // IPv4 loopback is required; IPv6 is optional (some PCs have it turned off).
  console.error("Could not start the server:", results[0].reason);
  process.exit(1);
}

console.log(`ASL Signal Translator is running at ${URL_TO_OPEN}`);
console.log("Keep this window open while you use the app. Close it (or press Ctrl+C) to stop.");
openBrowser();
