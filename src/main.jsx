import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import {
  LayoutDashboard,
  BookOpen,
  Wallet,
  Users,
  ChartColumn,
  Plus,
  RefreshCw,
  LogOut,
  X,
  ArrowRight,
  CornerUpLeft,
  Download,
  Landmark,
  ArrowUpRight,
  ArrowDownRight,
  Scale,
  Network,
} from "lucide-react";
import { report } from "./reports";
import "./theme.css";
import {sample,change} from './book.js';
let demo=null;
async function cloudPassword(email,password){
 const bytes=new TextEncoder()
 const material=await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveBits'])
 const data=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:bytes.encode('jon-contabilidad-v1:'+email.trim().toLowerCase())},material,256)
 return Array.from(new Uint8Array(data),v=>v.toString(16).padStart(2,'0')).join('')
}

const mobile = Capacitor.isNativePlatform();
let url = mobile
  ? import.meta.env.VITE_API_ORIGIN || localStorage.getItem("jon-api") || ""
  : "";
const today = () => new Date(Date.now() - 18000000).toISOString().slice(0, 10);
const usd = (n) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    n / 100,
  );
const monthLabel = (s) =>
  new Date(s + "-01T12:00:00").toLocaleDateString("es-PA", {
    month: "long",
    year: "numeric",
  });
const pages = [
  ["Resumen", LayoutDashboard],
  ["Diario", BookOpen],
  ["Cuentas", Wallet],
  ["Red", Users],
  ["Informes", ChartColumn],
];
const presets = [
  ["Ingreso", "1102", "4102"],
  ["Gasto", "5103", "1102"],
  ["Venta a crédito", "1201", "4101"],
  ["Compra a crédito", "5101", "2101"],
  ["Cobro", "1102", "1201"],
  ["Pago a proveedor", "2101", "1102"],
  ["Transferencia", "1101", "1102"],
  ["Aporte de capital", "1102", "3101"],
  ["Personalizado", "", ""],
];
let token = mobile ? "" : sessionStorage.getItem("jon-session") || "";
async function api(path, body) {
  if(path==='demo'){demo=sample();return structuredClone(demo)}
  if(demo){
    if(path==='logout'){demo=null;return {}}
    if(path!=='ledger')change(demo,path,body)
    return structuredClone(demo)
  }
  if (
    mobile &&
    (!url ||
      !url.startsWith("https://") ||
      !/^https:\/\/[^/?#]+$/.test(url) ||
      new URL(url).origin !== url)
  )
    throw Error("Escribe el origen HTTPS de tu servidor contable.");
  if(path==='login'||path==='register'){
    const r=await fetch(url+'/api/v1/health',{redirect:'error',signal:AbortSignal.timeout(10000)})
    if(!r.ok)throw Error('No se reconoce la API. Verifica la dirección HTTPS.')
    const info=await r.json()
    if(info.service!=='jon-contabilidad')throw Error('Este servidor no es Jon Contabilidad.')
    if(info.auth==='cloud-v1')body={...body,password:await cloudPassword(body.email,body.password)}
  }
  const r = await fetch(url + "/api/v1/" + path, {
    redirect:'error',
    method: body ? "POST" : "GET",
    signal: AbortSignal.timeout(12000),
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json();
  if (!r.ok) throw Object.assign(Error(data.error), { status: r.status });
  return data;
}
function session(value) {
  token = value;
  if (!mobile) sessionStorage.setItem("jon-session", value);
}
function Brand() {
  return (
    <div className="brand">
      <b>
        <Landmark size={21} />
      </b>
      Jon Contabilidad
    </div>
  );
}
function Login({ busy, run, error }) {
  const [register, set] = useState(false);
  return (
    <main className="login">
      <section className="intro">
        <Brand />
        <div>
          <small>GESTIÓN CONTABLE &nbsp; / &nbsp; USD</small>
          <h1>
            Las cuentas <br />
            de tu negocio, <br />
            <em>en orden.</em>
          </h1>
          <p>
            Registra ventas y gastos, consulta saldos y sigue los pagos de tus
            clientes y proveedores.
          </p>
        </div>
        <span>Desarrollado por Jonathan Cabrera</span>
      </section>
      <section className="access">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(
              register ? "register" : "login",
              Object.fromEntries(new FormData(e.target)),
            );
          }}
        >
          <h2>{register ? "Crear mi espacio" : "Iniciar sesión"}</h2>
          {mobile && !import.meta.env.VITE_API_ORIGIN && (
            <label>
              Servidor HTTPS de confianza
              <input
                type="url"
                defaultValue={url}
                placeholder="https://mi-servidor.example"
                onChange={(e) => {
                  url = e.target.value.trim().replace(/\/$/, "");
                  localStorage.setItem("jon-api", url);
                }}
              />
            </label>
          )}
          {register && (
            <label>
              Nombre del negocio
              <input required name="name" minLength={2} maxLength={60} />
            </label>
          )}
          <label>
            Correo electrónico
            <input type="email" required name="email" autoComplete="email" />
          </label>
          <label>
            Contraseña
            <input
              type="password"
              required
              name="password"
              placeholder="Mínimo 12 caracteres"
              minLength={12}
              maxLength={128}
              autoComplete={register ? "new-password" : "current-password"}
            />
          </label>
          {register&&<label>Código de invitación de la nube<input name="invite" type="password" autoComplete="off" placeholder="Opcional para uso local"/></label>}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Conectando…" : register ? "Crear cuenta" : "Entrar"}{" "}
            <ArrowRight size={18} />
          </button>
          <button type="button" className="link" onClick={() => set(!register)}>
            {register ? "Ya tengo cuenta" : "Registrarme"}
          </button>
          <hr />
          <button type="button" disabled={busy} onClick={() => run("demo", {})}>
            Probar sin conexión · Datos de ejemplo
          </button>
        </form>
      </section>
    </main>
  );
}
function Editor({ edit, close, data, save, error, busy }) {
  const { type, row } = edit;
  const [preset, choose] = useState(0);
  const dialog = useRef();
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  const names = {
    entries: row ? "Revertir asiento" : "Nuevo movimiento",
    accounts: "Nueva cuenta",
    contacts: row ? "Editar contacto" : "Nuevo contacto",
  };
  function submit(e) {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(e.target));
    if (type === "entries") {
      b.request = edit.request;
      if (row) b.reversal = row.id;
      else {
        const [whole, dec = ""] = b.amount.replace(",", ".").split(".");
        b.cents = Number(whole) * 100 + Number(dec.padEnd(2, "0"));
        delete b.amount;
      }
    }
    if (type === "contacts" && row) b.id = row.id;
    save(type, b);
  }
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="line">
        <h2>{names[type]}</h2>
        <button disabled={busy} aria-label="Cerrar" onClick={close}>
          <X size={18} />
        </button>
      </div>
      <form onSubmit={submit}>
        {type === "entries" ? (
          <>
            {row ? (
              <p>
                Se registrará un asiento inverso de {usd(row.cents)} por «
                {row.note}». El original seguirá en el diario.
              </p>
            ) : (
              <>
                <label>
                  Operación
                  <select
                    value={preset}
                    onChange={(e) => choose(+e.target.value)}
                  >
                    {presets.map(([label], i) => (
                      <option key={i} value={i}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Concepto
                  <input
                    name="note"
                    required
                    minLength={2}
                    maxLength={150}
                    placeholder="Ej. Venta de servicios"
                  />
                </label>
                <label>
                  Importe en USD
                  <input
                    name="amount"
                    inputMode="decimal"
                    required
                    pattern="[0-9]{1,8}([.,][0-9]{1,2})?"
                    placeholder="0.00"
                  />
                </label>
                {["debit", "credit"].map((name, i) => (
                  <label key={name + preset}>
                    {i ? "Haber" : "Debe"}
                    <select
                      required
                      name={name}
                      defaultValue={presets[preset][i + 1]}
                    >
                      <option value="">Elegir cuenta</option>
                      {data.accounts.map((a) => (
                        <option key={a.code} value={a.code}>
                          {a.code} · {a.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <label>
                  Cliente o proveedor
                  <select name="contact">
                    <option value="">Sin contacto</option>
                    {data.contacts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <label>
              Fecha
              <input
                type="date"
                name="date"
                required
                min={row?.date || "2000-01-01"}
                max="2099-12-31"
                defaultValue={row?.date > today() ? row.date : today()}
              />
            </label>
          </>
        ) : (
          <>
            <label>
              Nombre
              <input
                name="name"
                defaultValue={row?.name}
                required
                minLength={2}
                maxLength={100}
              />
            </label>
            {type === "accounts" ? (
              <>
                <label>
                  Código
                  <input
                    name="code"
                    required
                    pattern="[1-5][0-9]{3,7}"
                    inputMode="numeric"
                    placeholder="Ej. 1103"
                  />
                </label>
                <p>
                  El primer dígito define el grupo. 1 Activo · 2 Pasivo · 3
                  Patrimonio · 4 Ingreso · 5 Gasto.
                </p>
              </>
            ) : (
              <>
                <label>
                  Relación
                  <select name="kind" defaultValue={row?.kind}>
                    <option>Cliente</option>
                    <option>Proveedor</option>
                  </select>
                </label>
                <label>
                  Correo o teléfono
                  <input name="info" defaultValue={row?.info} maxLength={150} />
                </label>
              </>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy} className="primary">
          {busy
            ? "Guardando…"
            : row && type === "entries"
              ? "Confirmar reversión"
              : "Guardar"}
        </button>
      </form>
    </dialog>
  );
}
function download(entries) {
  const cell = (s) =>
    '"' +
    String(s)
      .replace(/^[\s]*[=+@-]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  const rows = [
    ["Fecha", "Asiento", "Concepto", "Debe", "Haber", "USD"],
    ...entries.map((e) => [
      e.date,
      e.id,
      e.note,
      e.debit,
      e.credit,
      (e.cents / 100).toFixed(2),
    ]),
  ];
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(
    new Blob(
      ["\ufeff" + rows.map((row) => row.map(cell).join(",")).join("\r\n")],
      { type: "text/csv" },
    ),
  );
  anchor.download = "diario.csv";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}
function App() {
  const [data, setData] = useState(null),
    [page, go] = useState(0),
    [edit, open] = useState(null);
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [month, period] = useState(""),
    [query, search] = useState("");
  const [filter, select] = useState("");
  async function run(path, body) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const result = await api(path, body);
      if (result.token) session(result.token);
      if (path !== "logout") setData(result);
      if (path === "entries") {
        period("");
        navigate(1);
      }
      if (path === "accounts" || path === "contacts") search("");
      open(null);
    } catch (e) {
      if (e.status === 401) {
        session("");
        setData(null);
        open(null);
      }
      warn(
        e instanceof TypeError || e.name === "TimeoutError"
          ? "No se pudo conectar. Vuelve a intentar."
          : e.message,
      );
    } finally {
      if (path === "logout") {
        session("");
        setData(null);
        navigate(0);
        period("");
      }
      wait(false);
    }
  }
  useEffect(() => {
    if (token) run("ledger");
  }, []);
  function navigate(i, f = "") {
    go(i);
    search("");
    select(f);
    warn("");
    window.scrollTo(0, 0);
  }
  function editor(type, row) {
    warn("");
    open({ type, row, request: crypto.randomUUID() });
  }
  if (!data) return <Login {...{ busy, run, error }} />;
  const { owner, entries, contacts, accounts } = data;
  const people = new Map(contacts.map((c) => [c.id, c.name]));
  const months = [
    ...new Set([
      today().slice(0, 7),
      ...entries.map((e) => e.date.slice(0, 7)),
    ]),
  ]
    .sort()
    .reverse();
  const periodReport = report(accounts, entries, month);
  const { totals, selected, net } = periodReport;
  const { balances, totals: closing, net: earnings } = month
    ? report(accounts, entries.filter((e) => e.date.slice(0, 7) <= month))
    : periodReport;
  const balance = (code) => balances.get(code).balance;
  const searchTerm = query.trim().toLowerCase();
  const matches = (s) => s.toLowerCase().includes(searchTerm);
  const visible = selected.filter(
    (e) =>
      (!filter || [e.debit, e.credit, e.contact].includes(filter)) &&
      matches(
        [e.note, e.debit, e.credit, people.get(e.contact), e.date].join(" "),
      ),
  );
  const reversed = new Set(entries.map((e) => e.reversal));
  const cash = balance("1101") + balance("1102");
  const metrics = [
    ["Caja y banco", cash, Wallet],
    ["Ingresos", totals.Ingreso, ArrowUpRight],
    ["Gastos", totals.Gasto, ArrowDownRight],
    ["Resultado", net, Scale],
  ];
  const timeline = months
    .filter((m) => !month || m <= month)
    .slice(0, 6)
    .reverse()
    .map((m) => ({ m, ...report(accounts, entries, m).totals }));
  const peak = Math.max(
    1,
    ...timeline.flatMap((x) => [Math.abs(x.Ingreso), Math.abs(x.Gasto)]),
  );
  const title =
    page === 3
      ? "Clientes y proveedores"
      : page === 2
        ? "Plan de cuentas"
        : page === 1
          ? "Libro diario"
          : pages[page][0];
  const label =
    page === 2 ? "Nueva cuenta" : page === 3 ? "Nuevo contacto" : "Movimiento";
  const empty = <p className="empty">No hay registros para esta selección.</p>;
  const periodName = month ? monthLabel(month) : "Todo el historial";
  const cutoff = month ? "Al cierre de " + periodName : "Saldo acumulado";
  const cards = (
    <div className="metrics">
      {metrics.map(([name, value, Icon], i) => (
        <article key={name}>
          <div className="line">
            {name}
            <Icon size={19} />
          </div>
          <strong>{usd(value)}</strong>
          <small>{i ? periodName : cutoff}</small>
        </article>
      ))}
    </div>
  );
  function journal(rows) {
    return (
      <>
        {rows.length
          ? rows.map((e) => (
              <div className="item" key={e.id}>
                <div className="identifier">#{e.id}</div>
                <div className="grow">
                  <b>{e.note}</b>
                  <span>
                    {e.date}{" "}
                    {people.has(e.contact) ? " · " + people.get(e.contact) : ""}
                  </span>
                  <span>
                    Debe {e.debit} · {balances.get(e.debit).name} &nbsp; /
                    &nbsp; Haber {e.credit} · {balances.get(e.credit).name}
                  </span>
                </div>
                <b>{usd(e.cents)}</b>
                {page === 1 && !e.reversal && !reversed.has(e.id) && (
                  <button
                    aria-label={"Revertir asiento " + e.id}
                    title="Revertir"
                    onClick={() => editor("entries", e)}
                  >
                    <CornerUpLeft size={15} />
                  </button>
                )}
                {reversed.has(e.id) && <small>Revertido</small>}
              </div>
            ))
          : empty}
      </>
    );
  }
  return (
    <div className="shell">
      <aside>
        <Brand />
        <nav>
          {pages.map(([name, Icon], i) => (
            <button
              key={name}
              aria-current={page === i ? "page" : undefined}
              onClick={() => navigate(i)}
            >
              <Icon size={19} />
              {name}
            </button>
          ))}
        </nav>
        <div className="author">
          Jonathan Cabrera
          <br />
          Jon Contabilidad · USD
        </div>
      </aside>
      <main className="content">
        <header className="line">
          <div className="business">
            <Network size={18} />
            {owner.name}
            {!owner.email && <small>Demo</small>}
          </div>
          <div className="actions">
            <button
              aria-label="Sincronizar"
              title="Sincronizar"
              disabled={busy}
              onClick={() => run("ledger")}
            >
              <RefreshCw size={17} />
            </button>
            <button
              aria-label="Cerrar sesión"
              disabled={busy}
              onClick={() => run("logout")}
            >
              <LogOut size={17} />
            </button>
          </div>
        </header>
        <div className="line title">
          <h1>{title}</h1>
          <div className="actions">
            <select
              aria-label="Período"
              value={month}
              onChange={(e) => period(e.target.value)}
            >
              <option value="">Todo el historial</option>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
            <button
              className="primary"
              onClick={() =>
                editor(
                  page === 2 ? "accounts" : page === 3 ? "contacts" : "entries",
                )
              }
            >
              <Plus size={17} />
              {label}
            </button>
          </div>
        </div>
        {!edit && error && <p role="alert">{error}</p>}
        {(page === 0 || page === 4) && cards}
        {page === 0 && (
          <>
            <div className="split">
              <section>
                <h2>Ingresos y gastos</h2>
                <div className="legend">
                  Ingresos <span>Gastos</span>
                </div>
                <div className="chart">
                  {timeline.map((x) => (
                    <div className="group" key={x.m}>
                      <div className="bars">
                        {["Ingreso", "Gasto"].map((k) => (
                          <div
                            key={k}
                            title={k + " " + usd(x[k])}
                            aria-label={k + " " + usd(x[k])}
                            style={{
                              height: (Math.abs(x[k]) / peak) * 100 + "%",
                            }}
                          />
                        ))}
                      </div>
                      <small>
                        {monthLabel(x.m).slice(0, 3)} {x.m.slice(2, 4)}
                      </small>
                    </div>
                  ))}
                </div>
                <small>Magnitudes mensuales · USD</small>
              </section>
              <section>
                <h2>Pendientes</h2>
                <p>{cutoff}</p>
                {[
                  ["1201", "Por cobrar"],
                  ["2101", "Por pagar"],
                ].map(([code, n]) => (
                  <button
                    key={code}
                    className="pending"
                    onClick={() => {
                      period("");
                      navigate(1, code);
                    }}
                  >
                    {n}
                    <strong>{usd(balance(code))}</strong>
                    <ArrowRight size={17} />
                  </button>
                ))}
                <button className="link" onClick={() => navigate(3)}>
                  Ver clientes y proveedores
                </button>
              </section>
            </div>
            <section>
              <div className="line">
                <h2>Últimos movimientos</h2>
                <button className="link" onClick={() => navigate(1)}>
                  Ver diario <ArrowRight size={16} />
                </button>
              </div>
              {journal(selected.slice(0, 5))}
            </section>
          </>
        )}
        {page > 0 && page < 4 && (
          <section>
            <div className="line">
              <input
                className="search"
                type="search"
                placeholder="Buscar…"
                aria-label="Buscar"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {filter && (
                <button onClick={() => select("")}>
                  {people.get(filter) || filter} <X size={15} />
                </button>
              )}
              {page === 1 && !mobile && (
                <button onClick={() => download(visible)}>
                  <Download size={16} />
                  CSV
                </button>
              )}
              {page !== 1 && <small>{cutoff}</small>}
            </div>
            {page === 1 && journal(visible)}
            {page === 2 &&
              [...balances.values()]
                .filter((a) => matches(a.code + " " + a.name + " " + a.kind))
                .map((a) => (
                  <button
                    className="item wide"
                    key={a.code}
                    onClick={() => navigate(1, a.code)}
                  >
                    <small>{a.code}</small>
                    <div className="grow">
                      <b>{a.name}</b>
                      <span>{a.kind}</span>
                    </div>
                    <b>{usd(a.balance)}</b>
                    <ArrowRight size={15} />
                  </button>
                ))}
            {page === 3 &&
              (!contacts.length
                ? empty
                : contacts
                    .filter((c) =>
                      matches(c.name + " " + c.info + " " + c.kind),
                    )
                    .map((c) => {
                      const { balances: person } = report(
                        accounts,
                        asOf.filter((e) => e.contact === c.id),
                      );
                      return (
                        <div key={c.id} className="item">
                          <div className="grow">
                            <b>{c.name}</b>
                            <span>
                              {c.kind} · {c.info}
                            </span>
                            <span>
                              Por cobrar {usd(person.get("1201").balance)} · Por
                              pagar {usd(person.get("2101").balance)}
                            </span>
                          </div>
                          <button onClick={() => editor("contacts", c)}>
                            Editar
                          </button>
                          <button
                            aria-label={"Ver movimientos de " + c.name}
                            onClick={() => navigate(1, c.id)}
                          >
                            <ArrowRight size={16} />
                          </button>
                        </div>
                      );
                    }))}
          </section>
        )}
        {page === 4 && (
          <>
            <div className="split">
              <section>
                <h2>Estado de resultados</h2>
                <p>{periodName}</p>
                {[
                  ["Ingresos", totals.Ingreso],
                  ["Gastos", totals.Gasto],
                  ["Resultado neto", net],
                ].map(([n, v]) => (
                  <div key={n} className="line item">
                    {n}
                    <b>{usd(v)}</b>
                  </div>
                ))}
              </section>
              <section>
                <h2>Balance general</h2>
                <p>{cutoff}</p>
                {[
                  ["Activos", closing.Activo],
                  ["Pasivos", closing.Pasivo],
                  ["Patrimonio y resultados", closing.Patrimonio + earnings],
                ].map(([n, v]) => (
                  <div key={n} className="line item">
                    {n}
                    <b>{usd(v)}</b>
                  </div>
                ))}
              </section>
            </div>
            <section>
              <h2>Balance de comprobación</h2>
              <p>{cutoff}</p>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Cuenta</th>
                      <th>Debe</th>
                      <th>Haber</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...balances.values()].map((a) => (
                      <tr key={a.code}>
                        <td>
                          {a.code} · {a.name}
                        </td>
                        <td>{usd(a.debit)}</td>
                        <td>{usd(a.credit)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th>Total</th>
                      {["debit", "credit"].map((k) => (
                        <th key={k}>
                          {usd(
                            [...balances.values()].reduce(
                              (s, a) => s + a[k],
                              0,
                            ),
                          )}
                        </th>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
      {edit && (
        <Editor
          {...{
            edit,
            data,
            busy,
            error,
            save: run,
            close: () => {
              open(null);
              warn("");
            },
          }}
        />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
