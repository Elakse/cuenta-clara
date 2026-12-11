export const clean = (value) =>
  String(value ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
export const normalized = (value) =>
  clean(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function cents(value, { empty = true } = {}) {
  const text = clean(value);
  if (!text && empty) return 0;
  const negative = /^\(.+\)$/.test(text);
  const unsigned = negative ? text.slice(1, -1) : text;
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)\.\d{2}$/.test(unsigned))
    throw new Error("ARCA mostró un formato de importe desconocido.");
  const [whole, fraction] = unsigned.replaceAll(",", "").split(".");
  const result = Number(whole) * 100 + Number(fraction);
  if (!Number.isSafeInteger(result))
    throw new Error("El importe excede el rango seguro.");
  return negative ? -result : result;
}
export const amount = (value) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
  }).format(value / 100);
export const nativeAmount = (value) => {
  if (!Number.isSafeInteger(value) || value <= 0)
    throw new Error("Importe inválido");
  return `${Math.floor(value / 100)}.${String(value % 100).padStart(2, "0")}`;
};
export function periodKey(period) {
  const match = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(clean(period));
  if (!match) throw new Error("ARCA mostró un período desconocido.");
  return Number(match[2]) * 12 + Number(match[1]) - 1;
}
export function civilDate(value) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(clean(value));
  if (!match) throw new Error("Fecha de cálculo desconocida.");
  const [, d, m, y] = match;
  const date = new Date(Date.UTC(+y, +m - 1, +d));
  if (
    date.getUTCDate() !== +d ||
    date.getUTCMonth() !== +m - 1 ||
    date.getUTCFullYear() !== +y
  )
    throw new Error("Fecha inválida.");
  return `${y}-${m}-${d}`;
}
export function snapshot(raw) {
  const groups = [];
  let current = null;
  const issues = [];
  for (const row of raw.rows) {
    const c = row.cells.map(clean);
    if (c.length !== 11 || !c.some(Boolean)) continue;
    if (normalized(c[6]) === "descripcion") continue;
    if (normalized(c[6]) === "saldo") {
      if (!current || current.period !== c[2]) {
        issues.push("Hay un saldo sin movimientos reconocidos.");
        continue;
      }
      current.balance = cents(c[10]);
      current.credit = Math.max(0, current.balance);
      current.outstanding = Math.max(0, -current.balance);
      const net = current.movements.reduce(
        (sum, m) => sum + m.credit - m.debit,
        0,
      );
      if (net !== current.balance)
        issues.push(
          `No se pudo conciliar ${current.period}, impuesto ${current.tax}.`,
        );
      current.pendingPayment = current.movements
        .filter((m) => /^pago pendiente de conciliacion\b/.test(normalized(m.description)))
        .reduce((sum, m) => sum + m.credit, 0);
      // The reported balance can include unconfirmed credit. Keep it visible, but
      // don't propose any source from that budget until the account reconciles.
      current.sources = current.pendingPayment > 0 ? [] : current.movements
        .filter((m) => m.eligible && m.credit > 0)
        .map((m) => ({ ...m, budgetId: current.id, amount: m.credit }));
      const components = new Map();
      for (const m of current.movements) {
        const key = `${m.concept}|${m.subconcept}`;
        const existing = components.get(key) || {
          concept: m.concept,
          subconcept: m.subconcept,
          net: 0,
          dueDate: null,
        };
        existing.net += m.credit - m.debit;
        if (m.debit > 0 && /obligacion mensual/.test(normalized(m.description)))
          existing.dueDate = m.date;
        components.set(key, existing);
      }
      current.obligations = [...components.values()]
        .filter((p) => p.net < 0)
        .map((p) => ({
          id: `${current.id}|${p.concept}|${p.subconcept}`,
          groupId: current.id,
          period: current.period,
          tax: current.tax,
          concept: p.concept,
          subconcept: p.subconcept,
          pending: -p.net,
          dueDate: p.dueDate,
          kind: p.subconcept === "019" ? "capital" : "accessory",
        }));
      if (
        current.obligations.reduce((sum, o) => sum + o.pending, 0) !==
          current.outstanding &&
        current.outstanding > 0
      ) {
        issues.push(
          `El saldo de ${current.period}, impuesto ${current.tax}, combina componentes que requieren revisión.`,
        );
      }
      groups.push(current);
      current = null;
      continue;
    }
    if (!/^\d{2}\/\d{4}$/.test(c[2]) || !/^\d{3,4}$/.test(c[3])) {
      issues.push("Hay una fila contable que no se reconoce.");
      continue;
    }
    periodKey(c[2]);
    const id = `${c[2]}|${c[3]}`;
    if (!current) current = { id, period: c[2], tax: c[3], movements: [] };
    if (current.id !== id) {
      issues.push("Cambió el grupo antes de su cierre.");
      current = { id, period: c[2], tax: c[3], movements: [] };
    }
    current.movements.push({
      id: `row:${row.index}`,
      rowIndex: row.index,
      period: c[2],
      tax: c[3],
      concept: c[4],
      subconcept: c[5],
      description: c[6],
      date: c[7],
      debit: cents(c[8]),
      credit: cents(c[9]),
      eligible: row.eligible,
    });
  }
  if (current) issues.push("La tabla termina sin cerrar un saldo.");
  if (new Set(groups.map((g) => g.id)).size !== groups.length)
    issues.push("Hay grupos duplicados.");
  const credit = groups.reduce((sum, g) => sum + g.credit, 0);
  const pendingByPeriod = new Map();
  let creditUnderReview = 0;
  for (const group of groups) {
    if (group.pendingPayment <= 0) continue;
    creditUnderReview += group.credit;
    pendingByPeriod.set(group.period, (pendingByPeriod.get(group.period) || 0) + group.pendingPayment);
  }
  const obligations = groups
    .flatMap((g) => g.obligations)
    .filter((o) => groups.find((g) => g.id === o.groupId).outstanding > 0);
  const outstanding = groups.reduce((sum, g) => sum + g.outstanding, 0);
  const calculation = civilDate(raw.calculationDate);
  const overdue = obligations
    .filter((o) => o.dueDate && civilDate(o.dueDate) < calculation)
    .reduce((sum, o) => sum + o.pending, 0);
  const overdueKnown = obligations.every((o) => !!o.dueDate);
  return {
    identity: raw.identity,
    calculationDate: raw.calculationDate,
    range: raw.range,
    groups,
    obligations,
    sources: groups.flatMap((g) => g.sources),
    credit,
    creditUnderReview,
    pendingPayments: [...pendingByPeriod].map(([period, amount]) => ({ period, amount })),
    outstanding,
    overdue,
    overdueKnown,
    issues: [...new Set(issues)],
    fingerprint: JSON.stringify([
      raw.calculationDate,
      raw.range,
      groups.map((g) => [
        g.id,
        g.balance,
        g.movements.map((m) => [
          m.id,
          m.concept,
          m.subconcept,
          m.description,
          m.date,
          m.debit,
          m.credit,
          m.eligible,
        ]),
      ]),
    ]),
  };
}
// A verified transfer needs the paired ledger entries, not just equivalent totals.
function reconcileRows(before, after, transaction) {
  let saved;
  try {
    const [, range, groups] = JSON.parse(before.fingerprint);
    if (!["from", "to", "tax", "type"].every((k) => range?.[k] === after.range?.[k])) return null;
    saved = new Map(groups.map(([id, , rows]) => [id, rows.map(([, concept, sub, desc, date, debit, credit]) =>
      [concept, sub, normalized(desc), date, debit, credit])]));
  } catch { return null; }
  const source = transaction.source;
  const expected = new Map();
  const add = (id, match) => expected.set(id, [...(expected.get(id) || []), match]);
  add(source.budgetId, (r) => r[0] === source.concept && r[1] === source.subconcept &&
    /^debito reimput\b/.test(r[2]) && r[4] === source.amount && r[5] === 0);
  for (const d of transaction.destinations)
    add(d.groupId, (r) => r[0] === d.concept && r[1] === d.subconcept &&
      /^credito reimput\b/.test(r[2]) && r[3] === source.date && r[4] === 0 && r[5] === d.amount);
  let interestChange = 0;
  for (const group of after.groups) {
    const old = saved.get(group.id);
    if (!old || !Array.isArray(group.movements)) return null;
    const next = group.movements.map((m) =>
      [m.concept, m.subconcept, normalized(m.description), m.date, m.debit, m.credit]);
    const isInterest = (r) => r[1] === "051" && /^intereses resarcit/.test(r[2]) && r[4] >= 0 && r[5] === 0;
    const inDestination = transaction.destinations.some((d) => d.groupId === group.id && d.subconcept === "019");
    const prior = inDestination ? old.filter((r) => !isInterest(r)) : old;
    const now = inDestination ? next.filter((r) => !isInterest(r)) : next;
    if (inDestination) interestChange += next.filter(isInterest).reduce((n, r) => n + r[4], 0)
      - old.filter(isInterest).reduce((n, r) => n + r[4], 0);
    const remaining = now.slice();
    let sourceRelabels = 0;
    for (const row of prior) {
      let index = remaining.findIndex((r) => JSON.stringify(r) === JSON.stringify(row));
      if (index < 0 && group.id === source.budgetId && sourceRelabels === 0 &&
          row[0] === source.concept && row[1] === source.subconcept && row[3] === source.date &&
          row[4] === 0 && row[5] === source.amount && /^credito reimput /.test(row[2])) {
        index = remaining.findIndex((r) => r[0] === row[0] && r[1] === row[1] &&
          r[2] === row[2].replace(/^credito reimput /, "pago ") &&
          r[3] === row[3] && r[4] === row[4] && r[5] === row[5]);
        if (index >= 0) sourceRelabels++;
      }
      if (index < 0) return null;
      remaining.splice(index, 1);
    }
    for (const match of expected.get(group.id) || []) {
      const index = remaining.findIndex(match);
      if (index < 0) return null;
      remaining.splice(index, 1);
    }
    if (remaining.length) return null;
  }
  return { interestChange };
}
export function verifyTransaction(before, after, transaction) {
  if (before.identity !== after.identity)
    return { ok: false, reason: "Cambió el contribuyente." };
  if (after.issues.length)
    return { ok: false, reason: "El cálculo nuevo no se pudo conciliar." };
  if (
    before.groups.length !== after.groups.length ||
    after.groups.some((g) => !before.groups.some((old) => old.id === g.id))
  )
    return { ok: false, reason: "Cambió el alcance del cálculo." };
  if (before.fingerprint) {
    const result = reconcileRows(before, after, transaction);
    return result ? { ok: true, ...result } : {
      ok: false,
      reason: "No encontré el débito y los créditos esperados en un cálculo sin otros cambios. Revisá ARCA antes de repetir.",
    };
  }
  // Legacy callers without the original ledger fingerprint: keep exact balance checks.
  const delta = new Map([
    [transaction.source.budgetId, -transaction.source.amount],
  ]);
  for (const destination of transaction.destinations)
    delta.set(
      destination.groupId,
      (delta.get(destination.groupId) || 0) + destination.amount,
    );
  for (const [id, change] of delta) {
    const old = before.groups.find((g) => g.id === id),
      next = after.groups.find((g) => g.id === id);
    if (!old || !next || next.balance !== old.balance + change)
      return {
        ok: false,
        reason:
          "El resultado no coincide con el reparto esperado. Revisá ARCA antes de continuar.",
      };
  }
  for (const group of before.groups) {
    if (
      !delta.has(group.id) &&
      after.groups.find((g) => g.id === group.id)?.balance !== group.balance
    )
      return {
        ok: false,
        reason: "Cambió otra obligación durante la operación.",
      };
  }
  return { ok: true };
}
