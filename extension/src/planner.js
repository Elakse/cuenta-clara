import { periodKey } from "./domain.js";
const supported = (tax) => ["020", "021", "024"].includes(tax);
// These edges are proposals for native review, never a statement of server acceptance.
const draftCompatible = (source, destination) =>
  supported(source.tax) &&
  supported(destination.tax) &&
  destination.kind === "capital" &&
  !(
    source.period === destination.period &&
    source.tax === destination.tax &&
    source.concept === destination.concept &&
    source.subconcept === destination.subconcept
  );
function flow(sources, debts) {
  const n = 2 + sources.length + debts.length,
    sink = n - 1,
    graph = Array.from({ length: n }, () => []);
  const edges = [];
  const add = (from, to, capacity, meta) => {
    const edge = {
      to,
      capacity,
      initial: capacity,
      reverse: graph[to].length,
      meta,
    };
    const back = {
      to: from,
      capacity: 0,
      initial: 0,
      reverse: graph[from].length,
    };
    graph[from].push(edge);
    graph[to].push(back);
    if (meta) edges.push(edge);
  };
  sources.forEach((source, i) => {
    add(0, 1 + i, source.amount);
    debts
      .map((debt, j) => ({ debt, j }))
      .sort(
        (a, b) =>
          Number(b.debt.tax === source.tax) -
            Number(a.debt.tax === source.tax) || a.j - b.j,
      )
      .forEach(({ debt, j }) => {
        if (draftCompatible(source, debt))
          add(1 + i, 1 + sources.length + j, source.amount, {
            source: source.id,
            destination: debt.id,
          });
      });
  });
  debts.forEach((debt, j) => add(1 + sources.length + j, sink, debt.pending));
  let total = 0;
  while (true) {
    const parent = Array(n).fill(null),
      queue = [0];
    parent[0] = { node: -1 };
    for (let q = 0; q < queue.length && !parent[sink]; q++) {
      const node = queue[q];
      graph[node].forEach((edge, index) => {
        if (edge.capacity > 0 && !parent[edge.to]) {
          parent[edge.to] = { node, index };
          queue.push(edge.to);
        }
      });
    }
    if (!parent[sink]) break;
    let increment = Number.MAX_SAFE_INTEGER;
    for (let node = sink; node !== 0; node = parent[node].node) {
      const p = parent[node];
      increment = Math.min(increment, graph[p.node][p.index].capacity);
    }
    for (let node = sink; node !== 0; node = parent[node].node) {
      const p = parent[node],
        edge = graph[p.node][p.index];
      edge.capacity -= increment;
      graph[node][edge.reverse].capacity += increment;
    }
    total += increment;
  }
  return {
    total,
    allocations: edges
      .filter((e) => e.initial > e.capacity)
      .map((e) => ({ ...e.meta, amount: e.initial - e.capacity })),
  };
}
export function propose(account) {
  if (account.issues.length)
    return {
      transactions: [],
      coverage: 0,
      remaining: account.outstanding,
      uncertainties: account.issues,
      executable: false,
    };
  const debts = account.obligations
    .filter(
      (o) =>
        o.kind === "capital" &&
        supported(o.tax) &&
        periodKey(o.period) >= periodKey("07/2004"),
    )
    .sort(
      (a, b) =>
        periodKey(a.period) - periodKey(b.period) || a.tax.localeCompare(b.tax),
    );
  const sources = account.sources.filter(
    (s) =>
      supported(s.tax) &&
      periodKey(s.period) >= periodKey("07/2004") &&
      s.amount <= account.groups.find((g) => g.id === s.budgetId).credit,
  );
  if (sources.length > 12)
    return {
      transactions: [],
      coverage: 0,
      remaining: account.outstanding,
      uncertainties: [
        "Hay demasiadas fuentes para preparar un reparto completo con esta versión.",
      ],
      executable: false,
    };
  let best = { total: 0, allocations: [], selected: [], sameTax: 0 };
  for (let mask = 1; mask < 2 ** sources.length; mask++) {
    const selected = sources.filter((_, i) => mask & (2 ** i));
    const total = selected.reduce((sum, s) => sum + s.amount, 0);
    if (total > account.outstanding || total < best.total) continue;
    const budgets = new Map();
    for (const s of selected)
      budgets.set(s.budgetId, (budgets.get(s.budgetId) || 0) + s.amount);
    if (
      [...budgets].some(
        ([key, sum]) => sum > account.groups.find((g) => g.id === key).credit,
      )
    )
      continue;
    const result = flow(selected, debts);
    if (result.total !== total) continue;
    const sameTax = result.allocations
      .filter(
        (a) =>
          sources.find((s) => s.id === a.source).tax ===
          debts.find((d) => d.id === a.destination).tax,
      )
      .reduce((sum, a) => sum + a.amount, 0);
    if (
      total > best.total ||
      sameTax > best.sameTax ||
      (total === best.total &&
        sameTax === best.sameTax &&
        selected.length < best.selected.length)
    )
      best = { ...result, selected, sameTax };
  }
  const transactions = best.selected.map((source) => ({
    source,
    destinations: best.allocations
      .filter((a) => a.source === source.id)
      .map((a) => ({
        ...debts.find((d) => d.id === a.destination),
        amount: a.amount,
      })),
  }));
  const uncertainties = [
    "Cada origen requiere comprobar su importe aplicado y remanente en el formulario nativo.",
  ];
  if (
    transactions.some(
      (t) =>
        t.source.tax === "024" || t.destinations.some((d) => d.tax === "024"),
    )
  )
    uncertainties.push(
      "Los casos de Obra Social requieren revisar la regla del caso y lo que acepta ARCA.",
    );
  if (account.obligations.some((o) => o.kind !== "capital"))
    uncertainties.push(
      "Los accesorios quedan fuera de este reparto; requieren recálculo y revisión.",
    );
  return {
    transactions,
    coverage: best.total,
    remaining: account.outstanding - best.total,
    uncertainties,
    executable: false,
  };
}
export function canFillOrigin(form, transaction) {
  const source = transaction.source;
  if (
    !form ||
    form.period !== source.period ||
    form.tax !== source.tax ||
    form.concept !== source.concept ||
    form.subconcept !== source.subconcept ||
    form.date !== source.date ||
    form.original !== source.amount
  )
    return "El formulario no coincide con el origen elegido.";
  if (form.applied !== 0)
    return "Parte de este pago ya cubre su obligación original. Esta versión no reconstruye ese pago.";
  const already = (form.details || []).reduce((sum, d) => sum + d.amount, 0);
  if (form.credit < source.amount - already)
    return "El saldo disponible cambió.";
  if (
    transaction.destinations.reduce((sum, d) => sum + d.amount, 0) !==
    form.original
  )
    return "No se conoce cómo cerrar esta operación conservando un remanente.";
  if (form.remainder < 0 || form.remainder > form.original)
    return "El remanente informado no se reconoce.";
  return null;
}

// Product scope, not a guarantee of server acceptance. Only fully allocated,
 // ordinary sources and the named Obra Social adjustment can use the panel.
export function panelEligible({ source, destinations }) {
  if (!destinations.length || source.concept !== "019") return false;
  if (!destinations.every(d => supported(d.tax) && d.kind === "capital" &&
    d.concept === "019" && d.subconcept === "019" && d.amount > 0)) return false;
  if (destinations.reduce((sum, d) => sum + d.amount, 0) !== source.amount) return false;
  if (source.subconcept === "078") return source.tax === "024" &&
    destinations.every(d => d.tax === "020" || d.tax === "021");
  if (source.subconcept !== "019") return false;
  if (source.tax === "024") return destinations.every(d => d.tax === "024" && d.period !== source.period);
  return supported(source.tax) && destinations.every(d => d.tax !== "024");
}
