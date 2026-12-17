import { change, check, newBook, field } from "../src/book.js";
const bytes = new TextEncoder();
const hex = (b) =>
  Array.from(new Uint8Array(b), (v) => v.toString(16).padStart(2, "0")).join(
    "",
  );
const fresh = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async (s) =>
  hex(await crypto.subtle.digest("SHA-256", bytes.encode(s)));
function equal(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length)
    return false;
  let different = 0;
  for (let i = 0; i < a.length; i++)
    different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return different === 0;
}
async function verifier(pass, salt, key) {
  const material = await crypto.subtle.importKey(
    "raw",
    bytes.encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(
    await crypto.subtle.sign("HMAC", material, bytes.encode(salt + ":" + pass)),
  );
}
async function readBody(req) {
  check(
    req.headers.get("content-type")?.split(";")[0] === "application/json",
    "Se requiere JSON.",
    415,
  );
  const reader = req.body?.getReader();
  check(reader);
  let size = 0,
    text = "";
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 8192) {
      await reader.cancel().catch(() => {});
      check(false, "Solicitud demasiado grande.", 413);
    }
    text += decoder.decode(value, { stream: true });
  }
  let b;
  try {
    b = JSON.parse(text + decoder.decode());
  } catch {
    check(false);
  }
  check(b && typeof b === "object" && !Array.isArray(b));
  return b;
}
async function handle(req, env, ctx, headers) {
  const url = new URL(req.url);
  const origin = req.headers.get("Origin");
  const method = req.method;
  const respond = (data, status = 200) =>
    Response.json(data, { status, headers });
  if (!url.pathname.startsWith("/api/")) {
    const asset = await env.ASSETS.fetch(req);
    const output = new Response(asset.body, asset);
    output.headers.set(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
    );
    output.headers.set("Referrer-Policy", "no-referrer");
    output.headers.set("X-Content-Type-Options", "nosniff");
    return output;
  }
  if (origin) {
    check(
      [url.origin, "capacitor://localhost", "https://localhost"].includes(
        origin,
      ),
      "Origen no permitido.",
      403,
    );
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    headers.set("Vary", "Origin");
  }
  if (method === "OPTIONS") return new Response(null, { status: 204, headers });
  check(url.pathname.startsWith("/api/v1/"), "Ruta desconocida.", 404);
  const path = url.pathname.slice(8);
  if (path === "health" && method === "GET")
    return respond({ service: "jon-contabilidad", auth: "cloud-v1" });
  const db = env.DB;
  check(
    db && env.JON_PEPPER?.length >= 32,
    "Falta configurar el servicio.",
    503,
  );
  check(["GET", "POST"].includes(method), "Método no permitido.", 405);
  if (method === "POST" && ["login", "register"].includes(path)) {
    const key = req.headers.get("CF-Connecting-IP") || "dev";
    check(
      (await env.ACCESS_LIMIT.limit({ key })).success,
      "Demasiados intentos. Espera un minuto.",
      429,
    );
    const b = await readBody(req);
    const email = field(b.email, 5, 180).toLowerCase();
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "Correo inválido.");
    check(
      typeof b.password === "string" && /^[a-f0-9]{64}$/.test(b.password),
      "Actualiza la aplicación.",
    );
    if (path === "login") {
      const key = "account:" + await digest(email);
      check(
        (await env.ACCESS_LIMIT.limit({ key })).success,
        "Demasiados intentos. Espera un minuto.",
        429,
      );
    }
    let id, book;
    if (path === "register") {
      check(
        env.JON_INVITE?.length >= 16 && equal(env.JON_INVITE, b.invite),
        "El registro requiere un código de invitación válido.",
        403,
      );
      const salt = fresh();
      id = crypto.randomUUID();
      book = newBook(field(b.name, 2, 60), email);
      const row = await db
        .prepare(
          "INSERT OR IGNORE INTO books(id,email,salt,verifier,payload) VALUES (?,?,?,?,?)",
        )
        .bind(
          id,
          email,
          salt,
          await verifier(b.password, salt, env.JON_PEPPER),
          JSON.stringify(book),
        )
        .run();
      check(row.meta.changes === 1, "No se pudo registrar la cuenta.", 409);
    } else {
      const row = await db
        .prepare("SELECT id,salt,verifier,payload FROM books WHERE email=?")
        .bind(email)
        .first();
      const pass = await verifier(
        b.password,
        row?.salt || fresh(),
        env.JON_PEPPER,
      );
      check(
        row && equal(row.verifier, pass),
        "Correo o contraseña incorrectos.",
        401,
      );
      id = row.id;
      book = JSON.parse(row.payload);
    }
    const token = fresh();
    await db
      .prepare("INSERT INTO sessions(hash,book,expires) VALUES(?,?,?)")
      .bind(await digest(token), id, Date.now() + 28800000)
      .run();
    ctx.waitUntil(
      db
        .prepare("DELETE FROM sessions WHERE expires<=?")
        .bind(Date.now())
        .run(),
    );
    return respond({ ...book, token });
  }
  const token = req.headers
    .get("Authorization")
    ?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  check(token, "Inicia sesión.", 401);
  const hash = await digest(token);
  if (path === "logout" && method === "POST") {
    await db.prepare("DELETE FROM sessions WHERE hash=?").bind(hash).run();
    return respond({ ok: true });
  }
  const row = await db
    .prepare(
      "SELECT b.id,b.revision,b.payload FROM books b JOIN sessions s ON b.id=s.book WHERE s.hash=? AND s.expires>?",
    )
    .bind(hash, Date.now())
    .first();
  check(row, "Inicia sesión de nuevo.", 401);
  if (method === "GET" && path === "ledger") {
    // D1 ya contiene el JSON validado al guardar cada revisión.
    headers.set("Content-Type", "application/json");
    return new Response(row.payload, { headers });
  }
  check(
    method === "POST" && ["accounts", "contacts", "entries"].includes(path),
    "Ruta desconocida.",
    404,
  );
  const book = JSON.parse(row.payload);
  const payload = JSON.stringify(change(book, path, await readBody(req)));
  check(
    bytes.encode(payload).length < 1500000,
    "El libro alcanzó el límite de esta versión. Exporta el diario.",
    413,
  );
  const saved = await db
    .prepare(
      "UPDATE books SET payload=?,revision=revision+1 WHERE id=? AND revision=?",
    )
    .bind(payload, row.id, row.revision)
    .run();
  check(
    saved.meta.changes === 1,
    "El libro cambió en otro dispositivo. Sincroniza e inténtalo otra vez.",
    409,
  );
  headers.set("Content-Type", "application/json");
  return new Response(payload, { status: 201, headers });
}
export default {
  async fetch(req, env, ctx) {
    const headers = new Headers({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    try {
      return await handle(req, env, ctx, headers);
    } catch (e) {
      return Response.json(
        { error: e.status ? e.message : "No se pudo completar la operación." },
        { status: e.status || 500, headers },
      );
    }
  },
};
