import test from "node:test";
import assert from "node:assert/strict";
import {
  cents,
  nativeAmount,
  periodKey,
  civilDate,
  snapshot,
  verifyTransaction,
} from "../src/domain.js";
import { propose, canFillOrigin } from "../src/planner.js";
import { initialBook } from "../demo/book.js";
import { nextDestination } from "../src/adapter.js";
test("moneda: miles, negativos, vacío y centavos exactos", () => {
  assert.equal(cents("1,234.56"), 123456);
  assert.equal(cents("(1,234.56)"), -123456);
  assert.equal(cents(""), 0);
  assert.equal(nativeAmount(123456), "1234.56");
});
test("moneda ambigua o inválida se rechaza", () => {
  for (const value of ["1.234,56", "1,23.45", "12.345", "NaN", "1e3", "-2.00"])
    assert.throws(() => cents(value));
  assert.throws(() => nativeAmount(0));
});
test("períodos y fechas civiles estrictos", () => {
  assert.ok(periodKey("01/2030") < periodKey("02/2030"));
  assert.throws(() => periodKey("13/2030"));
  assert.throws(() => civilDate("31/02/2030"));
  assert.equal(civilDate("12/07/2030"), "2030-07-12");
});
test("pendiente aún no vencido no desaparece por cabecera cero", () => {
  const account = snapshot(initialBook());
  assert.deepEqual(account.issues, []);
  assert.equal(account.credit, 2300000);
  assert.equal(account.outstanding, 2300000);
  assert.equal(account.overdue, 0);
  assert.equal(account.sources.length, 5);
});
test("varios iconos comparten dos presupuestos", () => {
  const account = snapshot(initialBook());
  const plan = propose(account);
  assert.equal(plan.coverage, 2300000);
  assert.equal(plan.transactions.length, 3);
  assert.equal(plan.remaining, 0);
  assert.equal(plan.executable, false);
  for (const group of account.groups) {
    assert.ok(
      plan.transactions
        .filter((t) => t.source.budgetId === group.id)
        .reduce((s, t) => s + t.source.amount, 0) <= group.credit,
    );
  }
});
test("todos los orígenes elegidos se usan completos sin exceder destino", () => {
  const a = snapshot(initialBook()),
    p = propose(a);
  for (const t of p.transactions)
    assert.equal(
      t.source.amount,
      t.destinations.reduce((sum, d) => sum + d.amount, 0),
    );
  for (const d of a.obligations)
    assert.ok(
      p.transactions
        .flatMap((t) => t.destinations)
        .filter((x) => x.id === d.id)
        .reduce((s, x) => s + x.amount, 0) <= d.pending,
    );
  assert.deepEqual(propose(a), p);
});
test("diferencia de un centavo bloquea la planificación", () => {
  const book = initialBook();
  book.rows[1].cells[10] = "(2,999.99)";
  const a = snapshot(book);
  assert.ok(a.issues.length);
  assert.equal(propose(a).coverage, 0);
});
test("no inventa conservar resto ante crédito mayor que deuda", () => {
  const book = initialBook();
  book.rows = book.rows.filter((r) => !["024"].includes(r.cells[3]));
  const a = snapshot(initialBook());
  a.obligations = a.obligations.map((d) => ({ ...d, pending: 100 }));
  a.outstanding = 300;
  const p = propose(a);
  assert.equal(p.coverage, 0);
  assert.equal(p.transactions.length, 0);
});
test("sin deuda no propone movimientos", () => {
  const a = snapshot(initialBook());
  a.obligations = [];
  a.outstanding = 0;
  assert.equal(propose(a).transactions.length, 0);
});
test("fuente aplicada en origen y formulario distinto bloquean carga", () => {
  const t = propose(snapshot(initialBook())).transactions[0],
    s = t.source;
  const f = {
    ...s,
    original: s.amount,
    applied: 0,
    credit: s.amount,
    remainder: s.amount,
    details: [],
  };
  assert.equal(canFillOrigin(f, t), null);
  assert.match(canFillOrigin({ ...f, applied: 1 }, t), /original/);
  assert.match(canFillOrigin({ ...f, tax: "020" }, t), /coincide/);
  assert.match(canFillOrigin({ ...f, credit: 1 }, t), /cambió/);
});
test("destinos ajenos o remanente distinto bloquean", () => {
  const t = propose(snapshot(initialBook())).transactions[0];
  assert.ok(nextDestination({ remainder: 1, details: [] }, t).error);
  assert.ok(
    nextDestination(
      {
        remainder: 0,
        details: [
          {
            period: "01/2000",
            tax: "020",
            concept: "019",
            subconcept: "019",
            amount: 1,
          },
        ],
      },
      t,
    ).error,
  );
});
test("verificación exige cambios exactos de origen y destino", () => {
  const before = snapshot(initialBook()),
    t = propose(before).transactions[0],
    after = structuredClone(before);
  after.groups.find((g) => g.id === t.source.budgetId).balance -=
    t.source.amount;
  for (const d of t.destinations)
    after.groups.find((g) => g.id === d.groupId).balance += d.amount;
  assert.equal(verifyTransaction(before, after, t).ok, false); // Totals without paired entries do not prove the move.
  assert.equal(verifyTransaction(before, before, t).ok, false);
  after.identity = "otro";
  assert.equal(verifyTransaction(before, after, t).ok, false);
});
test("un cambio ajeno impide continuar", () => {
  const before = snapshot(initialBook()),
    t = propose(before).transactions[0],
    after = structuredClone(before);
  after.groups.find((g) => g.id === t.source.budgetId).balance -=
    t.source.amount;
  for (const d of t.destinations)
    after.groups.find((g) => g.id === d.groupId).balance += d.amount;
  after.groups.find(
    (g) =>
      !t.destinations.some((d) => d.groupId === g.id) &&
      g.id !== t.source.budgetId,
  ).balance++;
  assert.equal(verifyTransaction(before, after, t).ok, false);
});
test("vencimiento de hoy no se presenta como mora", () => {
  const book = initialBook();
  book.calculationDate = "20/07/2030";
  assert.equal(snapshot(book).overdue, 0);
  book.calculationDate = "21/07/2030";
  assert.equal(snapshot(book).overdue, 2300000);
});
test("cambiar fechas o alcance invalida la huella", () => {
  const book = initialBook(),
    before = snapshot(book);
  book.rows[0].cells[7] = "21/07/2030";
  assert.notEqual(snapshot(book).fingerprint, before.fingerprint);
  const after = structuredClone(before);
  after.groups.push({ id: "nuevo", balance: 0 });
  assert.equal(
    verifyTransaction(before, after, propose(before).transactions[0]).ok,
    false,
  );
});
