export function report(accounts, entries, month = "") {
  const balances = new Map(
    accounts.map((a) => [a.code, { ...a, debit: 0, credit: 0, balance: 0 }]),
  );
  const selected = entries.filter((e) => !month || e.date.startsWith(month));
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
