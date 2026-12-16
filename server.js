import { createServer } from "node:http";
import { readFileSync, statSync, createReadStream, existsSync, readdirSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  check,
  field,
  openLedger,
  createOwner,
  snapshot,
  account,
  contact,
  post,
} from "./src/ledger.js";

if (existsSync(".env")) process.loadEnvFile(".env");
const secret = () => randomBytes(32).toString("hex");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const derive = promisify(scrypt);
async function hash(password, salt) {
  return derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
}
function assets() {
  const files = new Map();
  if (existsSync("dist/index.html")) {
    files.set("/", ["dist/index.html", "text/html"]);
    for (const name of readdirSync("dist/assets")) {
      const mime = {
        css: "text/css",
        js: "text/javascript",
        svg: "image/svg+xml",
      }[name.split(".").pop()];
      if (mime)
        files.set("/assets/" + name, [
          "dist/assets/" + name,
          mime,
        ]);
    }
  }
  return files;
}
export function service(db, publicOrigin = "") {
  if (publicOrigin)
    check(
      publicOrigin.startsWith("https://") &&
        new URL(publicOrigin).origin === publicOrigin,
      "JON_ORIGIN debe ser HTTPS sin barra final.",
    );
  const files = assets();
  // Mantener solo recursos públicos pequeños hasta el próximo reinicio.
  const cached = new Map();
  let remaining = 512 * 1024;
  for (const [filename] of files.values()) {
    if (cached.has(filename)) continue;
    const stat = statSync(filename, { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.size > Math.min(remaining, 256 * 1024)) continue;
    const content = readFileSync(filename);
    cached.set(filename, content);
    remaining -= content.length;
  }
  let active = 0,
    count = 0,
    until = 0;
  const server = createServer(async (req, res) => {
    function send(data, status = 200) {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(data));
    }
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    );
    try {
      const path = req.url.split("?")[0],
        origin = req.headers.origin;
      const expected =
        publicOrigin || "http://127.0.0.1:" + server.address().port;
      check(
        req.headers.host === new URL(expected).host,
        "Host incorrecto",
        403,
      );
      if (origin) {
        check(
          [expected, "capacitor://localhost", "https://localhost"].includes(
            origin,
          ),
          "Origen no permitido",
          403,
        );
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
        res.setHeader(
          "Access-Control-Allow-Headers",
          "Authorization, Content-Type",
        );
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      }
      if (req.method === "OPTIONS") {
        res.writeHead(204);
        return res.end();
      }
      if (req.method === "GET" && path==='/api/v1/health')return send({service:'jon-contabilidad',auth:'local'})
      if (req.method === "GET" && files.has(path)) {
        const [file, type] = files.get(path);
        res.setHeader("Content-Type", type);
        if (path !== "/")
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        const content = cached.get(file);
        if (content) return res.end(content);
        await pipeline(createReadStream(file), res);
        return;
      }
      const get = req.method === "GET";
      check(get || req.method === "POST", "Método no permitido", 405);
      let body = {};
      if (!get) {
        check(
          req.headers["content-type"] === "application/json",
          "Se requiere JSON",
          415,
        );
        let raw = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
          raw += chunk;
          check(raw.length <= 8192, "Solicitud demasiado grande", 413);
        }
        try {
          body = JSON.parse(raw);
        } catch {
          check(false);
        }
        check(body && typeof body === "object" && !Array.isArray(body));
      }
      if (
        !get &&
        ["/api/v1/register", "/api/v1/login", "/api/v1/demo"].includes(path)
      ) {
        if (Date.now() >= until) {
          count = 0;
          until = Date.now() + 60000;
        }
        check(
          ++count <= 30 && active < 4,
          "Espera un minuto antes de reintentar.",
          429,
        );
        active++;
        try {
          let uid;
          db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
          db.exec(
            "DELETE FROM owners WHERE email IS NULL AND id NOT IN (SELECT owner FROM sessions)",
          );
          if (path.endsWith("demo")) uid = createOwner(db, "Taller Horizonte");
          else {
            const email = field(body.email, 5, 180).toLowerCase();
            check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Correo inválido.");
            check(
              typeof body.password === "string" &&
                body.password.length >= 12 &&
                body.password.length <= 128,
              "Usa entre 12 y 128 caracteres.",
            );
            if (path.endsWith("register")) {
              const salt = secret();
              uid = createOwner(
                db,
                field(body.name, 2, 60),
                email,
                salt + ":" + (await hash(body.password, salt)).toString("hex"),
              );
            } else {
              const user = db
                .prepare("SELECT * FROM owners WHERE email=?")
                .get(email);
              const [salt, stored] = user
                ? user.hash.split(":")
                : [secret(), "00".repeat(64)];
              check(
                timingSafeEqual(
                  await hash(body.password, salt),
                  Buffer.from(stored, "hex"),
                ) && user,
                "Credenciales incorrectas.",
                401,
              );
              uid = user.id;
            }
          }
          const token = secret();
          db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
            digest(token),
            uid,
            Date.now() + 8 * 3600000,
          );
          return send({ token, ...snapshot(db, uid) });
        } finally {
          active--;
        }
      }
      const key = digest(
        req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] || "",
      );
      const uid = db
        .prepare("SELECT owner FROM sessions WHERE token=? AND expires>?")
        .get(key, Date.now())?.owner;
      check(uid, "Inicia sesión de nuevo.", 401);
      if (get && path === "/api/v1/ledger") return send(snapshot(db, uid));
      if (!get && path === "/api/v1/logout") {
        db.prepare("DELETE FROM sessions WHERE token=?").run(key);
        db.prepare("DELETE FROM owners WHERE id=? AND email IS NULL").run(uid);
        return send({ ok: true });
      }
      const routes = new Map([
        ["/api/v1/accounts", account],
        ["/api/v1/contacts", contact],
        ["/api/v1/entries", post],
      ]);
      check(!get && routes.has(path), "Ruta desconocida.", 404);
      routes.get(path)(db, uid, body);
      send(snapshot(db, uid), 201);
    } catch (e) {
      if (res.destroyed || res.headersSent) return;
      if (!e.status) console.error("Error interno", e.code);
      send(
        { error: e.status ? e.message : "Error del servidor." },
        e.status || 500,
      );
    }
  });
  server.on("close", () => db.close());
  return server;
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const port = Number(process.env.JON_PORT || 3045);
  service(
    openLedger(process.env.JON_DB || "ledger.sqlite"),
    process.env.JON_ORIGIN,
  ).listen(port, "127.0.0.1", () =>
    console.log("Jon Contabilidad · http://127.0.0.1:" + port),
  );
}
