import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { resolve, extname } from "node:path";
import { init } from "./store.mjs";
import { serve } from "./api.mjs";
const dir = process.env.DATA_DIR || "data";
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(resolve(dir, "foundry.sqlite"));
db.exec("pragma journal_mode=WAL");
const sql = (q, ...args) =>
  db
    .prepare(q)
    .all(
      ...args.map((x) => (x instanceof ArrayBuffer ? new Uint8Array(x) : x)),
    );
init(sql);
function transaction(fn) {
  db.exec("begin immediate");
  try {
    const result = fn();
    db.exec("commit");
    return result;
  } catch (e) {
    db.exec("rollback");
    throw e;
  }
}
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://localhost");
    if (url.pathname.startsWith("/api/") || url.pathname === "/health") {
      const request = new Request(url, {
        method: req.method,
        headers: req.headers,
        ...(req.method === "POST" ? { body: req, duplex: "half" } : {}),
      });
      const result = await serve(
        request,
        { ...process.env, LOCAL: true },
        sql,
        transaction,
      );
      res.writeHead(result.status, Object.fromEntries(result.headers));
      res.end(Buffer.from(await result.arrayBuffer()));
      return;
    }
    const file = resolve(
      "frontend/dist",
      "." + (url.pathname === "/" ? "/index.html" : url.pathname),
    );
    if (!file.startsWith(resolve("frontend/dist") + "/")) throw Error();
    const data = readFileSync(file);
    res.setHeader(
      "Content-Type",
      {
        ".css": "text/css",
        ".html": "text/html",
        ".js": "text/javascript",
        ".svg": "image/svg+xml",
        ".jpg": "image/jpeg",
        ".woff2": "font/woff2",
      }[extname(file)] || "application/octet-stream",
    );
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
}).listen(Number(process.env.PORT || 8030), process.env.HOST || "127.0.0.1");
