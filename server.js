// Local preview: node server.js  →  http://localhost:3000
// Serves public/ and the same functions Vercel runs.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import history from "./api/history.js";
import og from "./api/og.js";
import page from "./api/page.js";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, "public");
const PORT = process.env.PORT || 3000;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };
const ROUTES = { "/": page, "/api/page": page, "/api/history": history, "/api/og": og };

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const fn = ROUTES[url.pathname];
  if (fn) {
    req.query = Object.fromEntries(url.searchParams);
    try { return await fn(req, res); } catch (e) { console.error(e); res.statusCode = 500; return res.end("Server error"); }
  }
  const file = path.join(PUBLIC, path.normalize(url.pathname));
  if (!file.startsWith(PUBLIC + path.sep)) { res.statusCode = 403; return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.statusCode = 404; return res.end("Not found"); }
    res.setHeader("Content-Type", TYPES[path.extname(file)] || "application/octet-stream");
    res.end(data);
  });
}).listen(PORT, () => console.log(`Kept Buying running at http://localhost:${PORT}`));
