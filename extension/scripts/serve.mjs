import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
};
const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405);
      res.end();
      return;
    }
    const pathname = decodeURIComponent(
        new URL(req.url, "http://127.0.0.1").pathname,
      ),
      requested = path.resolve(
        root,
        `.${pathname === "/" ? "/demo/index.html" : pathname}`,
      );
    if (!requested.startsWith(root + path.sep)) {
      res.writeHead(403);
      res.end();
      return;
    }
    const data = await readFile(requested);
    res.writeHead(200, {
      "Content-Type":
        types[path.extname(requested)] || "application/octet-stream",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch {
    res.writeHead(404);
    res.end("No encontrado");
  }
});
server.listen(4178, "127.0.0.1", () =>
  console.log("Simulación: http://127.0.0.1:4178/demo/index.html"),
);
