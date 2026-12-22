export function report(accounts, entries, month = "") {
  const balances = new Map(
    accounts.map((a) => [a.code, { ...a, debit: 0, credit: 0, balance: 0 }]),
  );
  const selected = month ? entries.filter((e) => e.date.startsWith(month)) : entries;
  const totals = { Activo: 0, Pasivo: 0, Patrimonio: 0, Ingreso: 0, Gasto: 0 };
  for (const e of selected) {
    balances.get(e.debit).debit += e.cents;
    balances.get(e.credit).credit += e.cents;
  }
  for (const a of balances.values()) {
    a.balance = ["Activo", "Gasto"].includes(a.kind)
      ? a.debit - a.credit
      : a.credit - a.debit;
    totals[a.kind] += a.balance;
  }
  return { balances, totals, selected, net: totals.Ingreso - totals.Gasto };
}

export function closingEntries(entries, month) {
  return month ? entries.filter(e => e.date.slice(0, 7) <= month) : entries;
}

export function contactBalances(entries) {
  const balances = new Map();
  for (const {contact, debit, credit, cents} of entries) {
    if (contact == null) continue;
    const row = balances.get(contact) ?? { receivable: 0, payable: 0 };
    if (debit === "1201") row.receivable += cents;
    if (credit === "1201") row.receivable -= cents;
    if (credit === "2101") row.payable += cents;
    if (debit === "2101") row.payable -= cents;
    balances.set(contact, row);
  }
  return balances;
}

export function monthlyTotals(accounts, entries, months) {
  const grouped = new Map(months.map(month => [month, []]));
  for (const entry of entries) grouped.get(entry.date.slice(0, 7))?.push(entry);
  return months.map(m => ({ m, ...report(accounts, grouped.get(m)).totals }));
}
