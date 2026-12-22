import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  openLedger,
  createOwner,
  account,
  contact,
  post,
  snapshot,
} from "../src/ledger.js";
import { service } from "../server.js";
import { report, closingEntries, contactBalances, monthlyTotals } from "../src/reports.js";

const sale = () => ({
  request: randomUUID(),
  date: "2026-12-01",
  note: "Venta a crédito",
  debit: "1201",
  credit: "4101",
  cents: 10025,
});
function setup(t) {
  const db = openLedger(":memory:");
  const uid = createOwner(db, "Uno", "uno@example.org", "unused");
  t.after(() => db.close());
  return { db, uid };
}
test("El cobro reduce la deuda sin duplicar el ingreso", (t) => {
  const { db, uid } = setup(t);
  const id = contact(db, uid, { name: "Cliente", kind: "Cliente" });
  const first = { ...sale(), contact: id };
  assert.equal(post(db, uid, first), post(db, uid, first));
  post(db, uid, {
    ...sale(),
    date: "2027-01-01",
    debit: "1102",
    credit: "1201",
    cents: 4000,
    contact: id,
  });
  const { accounts, entries } = snapshot(db, uid);
  assert.equal(entries.length, 2);
  const r = report(accounts, entries);
  assert.equal(r.balances.get("1201").balance, 6025);
  assert.equal(r.net, 10025);
  assert.equal(r.balances.get("2101").balance, 0);
  assert.equal(r.totals.Activo, r.totals.Pasivo + r.totals.Patrimonio + r.net);
  assert.equal(report(accounts, entries, "2027-01").net, 0);
});
test("Reversión íntegra y única", (t) => {
  const { db, uid } = setup(t);
  const id = post(db, uid, sale());
  const reverse = () => post(db, uid, { ...sale(), reversal: id });
  reverse();
  assert.throws(reverse);
  const { accounts, entries } = snapshot(db, uid);
  assert.equal(report(accounts, entries).net, 0);
  assert.equal(entries.length, 2);
});
test("Validación de importes, fechas y códigos", (t) => {
  const { db, uid } = setup(t);
  for (const patch of [
    { date: "2026-02-30" },
    { cents: 0 },
    { cents: 1.2 },
    { cents: -25 },
    { credit: "1201" },
    { debit: "1999" },
  ]) {
    assert.throws(() => post(db, uid, { ...sale(), ...patch }));
  }
  account(db, uid, { code: "1103", name: "Caja chica" });
  assert.throws(() => account(db, uid, { code: "1103", name: "Otra caja" }));
  assert.equal(snapshot(db, uid).entries.length, 0);
});
test("Contactos y apuntes privados por usuario", (t) => {
  const { db, uid } = setup(t);
  const b = createOwner(db, "Dos", "dos@example.org", "unused");
  const id = contact(db, uid, { name: "Proveedor", kind: "Proveedor" });
  assert.throws(() => post(db, b, { ...sale(), contact: id }));
  const entry = post(db, uid, sale());
  assert.throws(() => post(db, b, { ...sale(), reversal: entry }));
  assert.deepEqual(snapshot(db, b).contacts, []);
});
test("Sesiones web y móviles, registro, datos de muestra y cierre", async (t) => {
  const server = service(openLedger(":memory:"));
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const host = "http://127.0.0.1:" + server.address().port;
  async function api(path, data, token = "", status = 200, origin = host) {
    const r = await fetch(host + "/api/v1/" + path, {
      method: data ? "POST" : "GET",
      headers: {
        Origin: origin,
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: data && JSON.stringify(data),
    });
    assert.equal(r.status, status);
    return r.json();
  }
  await api("ledger", undefined, "", 401);
  await api("demo", {}, "", 403, "https://example.org");
  const demo = await api("demo", {}, "", 200, "capacitor://localhost");
  assert.equal(demo.entries.length, 25);
  await api("logout", {}, demo.token);
  const user = {
    name: "Tienda",
    email: "demo@example.org",
    password: randomUUID(),
  };
  const a = await api("register", user);
  await api("entries", sale(), a.token, 201);
  const b = await api("login", user, "", 200, "https://localhost");
  assert.equal(b.entries.length, 1);
  await api("logout", {}, a.token);
  await api("ledger", undefined, a.token, 401);
  assert.equal((await api("ledger", undefined, b.token)).entries.length, 1);
});

test("Saldos por contacto acumulados al cierre y abonos posteriores", () => {
  const entries = [
    { contact: 1, date: "2026-01-10", debit: "1201", credit: "4101", cents: 600 },
    { contact: 2, date: "2026-02-10", debit: "5101", credit: "2101", cents: 400 },
    { contact: 1, date: "2026-03-10", debit: "1101", credit: "1201", cents: 200 },
  ];
  const feb = contactBalances(closingEntries(entries, "2026-02"));
  assert.deepEqual(feb.get(1), { receivable: 600, payable: 0 });
  assert.deepEqual(feb.get(2), { receivable: 0, payable: 400 });
  assert.equal(contactBalances(closingEntries(entries, "")).get(1).receivable, 400);
});


test("La serie mensual conserva el orden y los meses sin movimientos", () => {
  const accounts = [{code:"1000",kind:"Activo"},{code:"4000",kind:"Ingreso"}];
  const entries = [
    {date:"2026-01-01",debit:"1000",credit:"4000",cents:123},
    {date:"2026-03-10",debit:"1000",credit:"4000",cents:450},
  ];
  const months = ["2026-02","2026-03","2026-01"];
  assert.deepEqual(monthlyTotals(accounts, entries, months),
    months.map(m => ({m, ...report(accounts, entries, m).totals})));
});
