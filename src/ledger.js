import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";

export function check(
  ok,
  message = "Revisa los datos ingresados.",
  status = 400,
) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export function field(s, min = 2, max = 100) {
  check(
    typeof s === "string" && s.trim().length >= min && s.trim().length <= max,
  );
  return s.trim();
}
export function transaction(db, run) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const value = run();
    db.exec("COMMIT");
    return value;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export function openLedger(path) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS owners(id INTEGER PRIMARY KEY,name TEXT NOT NULL,email TEXT UNIQUE,hash TEXT);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,owner INTEGER REFERENCES owners ON DELETE CASCADE,expires INTEGER);
    CREATE TABLE IF NOT EXISTS accounts(owner INTEGER REFERENCES owners ON DELETE CASCADE,code TEXT,name TEXT,kind TEXT,PRIMARY KEY(owner,code));
    CREATE TABLE IF NOT EXISTS contacts(owner INTEGER REFERENCES owners ON DELETE CASCADE,id TEXT,name TEXT,kind TEXT,info TEXT,PRIMARY KEY(owner,id));
    CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY AUTOINCREMENT,owner INTEGER REFERENCES owners ON DELETE CASCADE,
      request TEXT,date TEXT,note TEXT,debit TEXT,credit TEXT,cents INTEGER CHECK(cents>0),contact TEXT,reversal INTEGER UNIQUE REFERENCES entries,
      UNIQUE(owner,request),CHECK(debit<>credit),FOREIGN KEY(owner,debit) REFERENCES accounts(owner,code),
      FOREIGN KEY(owner,credit) REFERENCES accounts(owner,code),FOREIGN KEY(owner,contact) REFERENCES contacts(owner,id));
    CREATE INDEX IF NOT EXISTS byDate ON entries(owner,date);`);
  return db;
}
const defaults = [
  ["1101", "Caja", "Activo"],
  ["1102", "Banco", "Activo"],
  ["1201", "Cuentas por cobrar", "Activo"],
  ["2101", "Cuentas por pagar", "Pasivo"],
  ["3101", "Capital", "Patrimonio"],
  ["4101", "Ventas", "Ingreso"],
  ["4102", "Servicios", "Ingreso"],
  ["5101", "Compras y materiales", "Gasto"],
  ["5102", "Alquiler", "Gasto"],
  ["5103", "Gastos operativos", "Gasto"],
];
export function createOwner(db, name, email = null, hash = null) {
  return transaction(db, () => {
    const uid = db
      .prepare(
        "INSERT OR IGNORE INTO owners(name,email,hash) VALUES(?,?,?) RETURNING id",
      )
      .get(name, email, hash)?.id;
    check(uid, "No se pudo crear la cuenta. Prueba iniciar sesión.", 409);
    const add = db.prepare("INSERT INTO accounts VALUES(?,?,?,?)");
    for (const row of defaults) add.run(uid, ...row);
    if (!email) example(db, uid);
    return uid;
  });
}
export function account(db, uid, b) {
  check(
    typeof b.code === "string" && /^[1-5]\d{3,7}$/.test(b.code),
    "El código debe tener de 4 a 8 dígitos y comenzar con 1 a 5.",
  );
  const kind = ["", "Activo", "Pasivo", "Patrimonio", "Ingreso", "Gasto"][
    +b.code[0]
  ];
  check(
    db
      .prepare("INSERT OR IGNORE INTO accounts VALUES(?,?,?,?)")
      .run(uid, b.code, field(b.name), kind).changes,
    "Ya existe esa cuenta.",
    409,
  );
}
export function contact(db, uid, b) {
  check(["Cliente", "Proveedor"].includes(b.kind));
  const args = [field(b.name), b.kind, field(b.info ?? "", 0, 150)];
  if (b.id) {
    check(
      typeof b.id === "string" &&
        db
          .prepare(
            "UPDATE contacts SET name=?,kind=?,info=? WHERE owner=? AND id=?",
          )
          .run(...args, uid, b.id).changes,
    );
    return b.id;
  }
  const id = randomUUID();
  db.prepare("INSERT INTO contacts VALUES(?,?,?,?,?)").run(uid, id, ...args);
  return id;
}
export function post(db, uid, b) {
  const { request, date } = b;
  check(typeof request === "string" && /^[a-f0-9-]{36}$/.test(request));
  check(
    typeof date === "string" &&
      /^20\d\d-\d\d-\d\d$/.test(date) &&
      Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().slice(0, 10) === date,
    "Fecha inválida.",
  );
  return transaction(db, () => {
    const previous = db
      .prepare("SELECT id FROM entries WHERE owner=? AND request=?")
      .get(uid, request);
    if (previous) return previous.id;
    let { debit, credit, cents, note, contact: person } = b;
    if (b.reversal !== undefined) {
      check(Number.isSafeInteger(b.reversal));
      const row = db
        .prepare("SELECT * FROM entries WHERE owner=? AND id=?")
        .get(uid, b.reversal);
      check(
        row &&
          !row.reversal &&
          date >= row.date &&
          !db.prepare("SELECT id FROM entries WHERE reversal=?").get(row.id),
        "No se puede revertir este asiento.",
        409,
      );
      debit = row.credit;
      credit = row.debit;
      cents = row.cents;
      person = row.contact;
      note = "Reversión #" + row.id + " · " + row.note.slice(0, 100);
    }
    check(
      Number.isSafeInteger(cents) && cents > 0 && cents <= 9999999999,
      "El importe debe ser positivo, con hasta dos decimales.",
    );
    check(
      typeof debit === "string" &&
        typeof credit === "string" &&
        debit !== credit,
      "Elige cuentas diferentes.",
    );
    check(
      db
        .prepare(
          "SELECT COUNT(*) AS n FROM accounts WHERE owner=? AND code IN (?,?)",
        )
        .get(uid, debit, credit).n === 2,
      "Cuenta inválida.",
    );
    if (person)
      check(
        typeof person === "string" &&
          db
            .prepare("SELECT id FROM contacts WHERE owner=? AND id=?")
            .get(uid, person),
        "Contacto inválido.",
      );
    return db
      .prepare(
        "INSERT INTO entries(owner,request,date,note,debit,credit,cents,contact,reversal) VALUES(?,?,?,?,?,?,?,?,?)",
      )
      .run(
        uid,
        request,
        date,
        field(note, 2, 150),
        debit,
        credit,
        cents,
        person || null,
        b.reversal ?? null,
      ).lastInsertRowid;
  });
}
export function snapshot(db, uid) {
  const owner = db.prepare("SELECT name,email FROM owners WHERE id=?").get(uid);
  const list = (table, sort) =>
    db
      .prepare("SELECT * FROM " + table + " WHERE owner=? ORDER BY " + sort)
      .all(uid);
  return {
    owner,
    accounts: list("accounts", "code"),
    contacts: list("contacts", "name"),
    entries: list("entries", "date DESC,id DESC"),
  };
}
function example(db, uid) {
  const a = contact(db, uid, {
    name: "Estudio Marea",
    kind: "Cliente",
    info: "hola@marea.example",
  });
  const b = contact(db, uid, {
    name: "Papel y Tinta",
    kind: "Proveedor",
    info: "ventas@papel.example",
  });
  const c = contact(db, uid, {
    name: "Café Central",
    kind: "Cliente",
    info: "contacto@central.example",
  });
  const now = new Date(Date.now() - 5 * 3600000);
  function entry(days, note, debit, credit, cents, person) {
    const date = new Date(+now - days * 86400000).toISOString().slice(0, 10);
    postExample.run(
      uid,
      randomUUID(),
      date,
      note,
      debit,
      credit,
      cents,
      person || null,
    );
  }
  const postExample = db.prepare(
    "INSERT INTO entries(owner,request,date,note,debit,credit,cents,contact) VALUES(?,?,?,?,?,?,?,?)",
  );
  entry(95, "Aporte inicial", "1102", "3101", 400000);
  for (let m = 3; m >= 0; m--) {
    entry(
      m * 30 + 3,
      "Diseño de identidad",
      "1102",
      "4102",
      243000 - m * 27000,
      a,
    );
    entry(m * 30 + 2, "Renta de oficina", "5102", "1102", 62000);
    entry(m * 30 + 1, "Insumos a crédito", "5101", "2101", 24850 + m * 1080, b);
    entry(m * 30, "Venta a crédito", "1201", "4101", 157000 - m * 21000, c);
    entry(m * 30, "Cobro de factura", "1102", "1201", 86000, c);
    entry(m * 30, "Abono a proveedor", "2101", "1102", 18000, b);
  }
}
