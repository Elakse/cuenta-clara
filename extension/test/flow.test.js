import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { initialBook, reconciliationBook, headers, formatNative, movement } from "../demo/book.js";
import { snapshot, cents, nativeAmount } from "../src/domain.js";
import { start } from "../src/main.js";
import { readLedger, readForm, fillDestination, DestinationFieldsError } from "../src/adapter.js";

const table = (rows) =>
  `<table><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
const wait = async (predicate) => {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error("La interfaz no llegó al estado esperado.");
};
function environment() {
  const dom = new JSDOM(
    '<!doctype html><html><head></head><body data-ccma-demo="true"></body></html>',
    { url: "http://127.0.0.1:4178/demo/index.html", pretendToBeVisual: true },
  );
  Object.defineProperty(dom.window.HTMLElement.prototype, "innerText", {
    get() {
      return this.textContent;
    },
    set(value) {
      this.textContent = value;
    },
    configurable: true,
  });
  // jsdom intentionally has no layout. These tests verify DOM behavior, not rendering.
  dom.window.HTMLElement.prototype.getClientRects = function () {
    return this.hidden || this.style.display === "none" ? [] : [{}];
  };
  for (const key of ["document", "location", "Event", "HTMLElement"])
    globalThis[key] = dom.window[key];
  globalThis.window = dom.window;
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
  globalThis.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
  globalThis.fetch = async (resource) => {
    assert.equal(new URL(resource).protocol, "file:");
    assert.match(String(resource), /theme\.css$/);
    return { text: () => readFile(new URL(resource), "utf8") };
  };
  let intent = null;
  globalThis.__CCMA_DEMO_BRIDGE__ = async (type, value) => {
    if (type === "INTENT_SET") intent = structuredClone(value);
    if (type === "INTENT_CLEAR") intent = null;
    return type === "INTENT_GET" ? structuredClone(intent) : true;
  };
  return { dom, getIntent: () => intent };
}
function renderLedger(book, onOrigin = () => {}) {
  document.body.dataset.screen = "ledger";
  document.body.innerHTML = `<div><p>FECHA DE CÁLCULO: ${book.calculationDate}</p><input id="perDesde1" value="${book.range.from}"><input id="perHasta1" value="${book.range.to}"><select id="tipoMov"><option>Todos</option></select><select id="MonoAut"><option>Todos</option></select>${table([headers, ...book.rows.map((r) => r.cells.map((c, i) => (i === 1 && r.eligible ? `<img title="Reafectar" data-row="${r.index}">` : c)))])}</div>`;
  document
    .querySelectorAll("img")
    .forEach((img) =>
      img.addEventListener("click", () => onOrigin(Number(img.dataset.row))),
    );
}
function renderForm(book, transaction, details, onAdd, onConfirm) {
  document.body.dataset.screen = "form";
  const s = transaction.source,
    allocated = details.reduce((sum, d) => sum + d.amount, 0),
    remaining = s.amount - allocated;
  const group = snapshot(book).groups.find((g) => g.id === s.budgetId);
  document.body.innerHTML =
    table([
      ["Pago origen efectuado"],
      ["IMPUESTO:", s.tax, "CONCEPTO:", s.concept],
      ["PERIODO:", s.period, "SUBCONCEPTO:", s.subconcept],
      ["IMPORTE:", formatNative(s.amount), "FECHA:", s.date],
    ]) +
    table([
      ["Pago destino"],
      ["PERIODO:", `<input id="periodo" value="${s.period}">`],
      [
        "IMPUESTO:",
        '<select id="impuestoAjax"><option value="-1">...</option><option>020</option><option>021</option><option>024</option></select>',
        "CONCEPTO:",
        '<select id="conceptoAjax" disabled><option value="-1">...</option></select>',
        "SUBCONCEPTO:",
        '<select id="subconceptoAjax" disabled><option value="-1">...</option></select>',
      ],
      [
        "IMPORTE:",
        '<input id="importe" value="' + nativeAmount(s.amount) + '">',
        "IMPORTE APLICADO AL PAGO ORIGEN",
        "0.00",
      ],
      ["SALDO ACREEDOR", formatNative(group.credit)],
      ["REMANENTE A REAFECTAR", formatNative(remaining)],
      ['<input type="button" id="Afectar" value="Agregar">'],
    ]) +
    table([
      ["Detalle de cambios"],
      [
        "",
        "Impuesto",
        "Concepto",
        "Subconcepto",
        "Período",
        "Importe",
        "Saldo",
        "Borrar",
      ],
      ...details.map((d) => [
        "",
        d.tax,
        d.concept,
        d.subconcept,
        d.period,
        formatNative(d.amount),
        "",
        "",
      ]),
    ]) +
    (remaining === 0
      ? '<button id="native-confirm">Confirmar cambios ficticios</button>'
      : "");
  const tax = document.getElementById("impuestoAjax"),
    concept = document.getElementById("conceptoAjax"),
    sub = document.getElementById("subconceptoAjax");
  tax.addEventListener("change", () =>
    queueMicrotask(() => {
      concept.innerHTML = '<option value="-1">...</option><option>019</option>';
      concept.disabled = false;
    }),
  );
  concept.addEventListener("change", () =>
    queueMicrotask(() => {
      sub.innerHTML = '<option value="-1">...</option><option>019</option>';
      sub.disabled = false;
    }),
  );
  document
    .getElementById("Afectar")
    .addEventListener("click", () =>
      onAdd({
        period: document.getElementById("periodo").value,
        tax: tax.value,
        concept: concept.value,
        subconcept: sub.value,
        amount: cents(document.getElementById("importe").value),
      }),
    );
  document
    .getElementById("native-confirm")
    ?.addEventListener("click", onConfirm);
}
function apply(book, transaction) {
  book.rows.find((r) => r.index === transaction.source.rowIndex).eligible =
    false;
  const source = transaction.source;
  const changes = [
    {
      period: source.period,
      tax: source.tax,
      row: movement(
        source.period,
        source.tax,
        source.subconcept,
        "Débito Reimput ficticio",
        book.calculationDate,
        source.amount,
      ),
    },
    ...transaction.destinations.map((d) => ({
      period: d.period,
      tax: d.tax,
      row: movement(
        d.period,
        d.tax,
        d.subconcept,
        "Crédito Reimput ficticio",
        source.date,
        0,
        d.amount,
      ),
    })),
  ];
  for (const change of changes) {
    let tax = "";
    const index = book.rows.findIndex((r) => {
      if (r.cells[3]) tax = r.cells[3];
      return (
        r.cells[2] === change.period &&
        tax === change.tax &&
        r.cells[6] === "Saldo"
      );
    });
    assert.ok(index >= 0);
    book.rows.splice(index, 0, change.row);
  }
  let net = 0;
  for (const row of book.rows) {
    if (row.cells[6] === "Saldo") {
      row.cells[10] = net < 0 ? `(${formatNative(net)})` : formatNative(net);
      net = 0;
    } else net += cents(row.cells[9]) - cents(row.cells[8]);
  }
  book.rows = book.rows.map((r, index) => ({ ...r, index }));
}
test("lector DOM elige tabla anidada correcta y conserva ARCA al salir", async () => {
  const { dom } = environment(),
    book = initialBook();
  renderLedger(book);
  const before = await readLedger();
  assert.equal(before.account.credit, 2300000);
  assert.equal(before.account.issues.length, 0);
  await start();
  await globalThis.__CCMA_DEMO_VIEW__.open();
  const root = document.getElementById("cuenta-clara-root").shadowRoot;
  assert.match(root.textContent, /El saldo está/);
  assert.ok(document.documentElement.classList.contains("cuenta-clara-active"));
  const during = await readLedger();
  assert.equal(during.account.fingerprint, before.account.fingerprint);
  root.querySelector("[data-action=original]").click();
  assert.equal(
    document.documentElement.classList.contains("cuenta-clara-active"),
    false,
  );
  assert.equal(document.querySelectorAll("img[title=Reafectar]").length, 5);
  dom.window.close();
});
test("flujo integrado sintético: tres orígenes, cuatro destinos, confirmación siempre manual", async () => {
  const env = environment(),
    book = initialBook();
  let opened = null,
    adds = 0,
    confirmations = 0;
  for (let operation = 0; operation < 3; operation++) {
    renderLedger(book, (index) => (opened = index));
    await start();
    await globalThis.__CCMA_DEMO_VIEW__.open();
    let root = document.getElementById("cuenta-clara-root").shadowRoot;
    root.querySelector("[data-action=prepare]").click();
    await wait(() => root.querySelector("[data-action=origin]"));
    root.querySelector("[data-action=origin]").click();
    await wait(() => env.getIntent() && opened !== null);
    const transaction = env.getIntent().transaction;
    assert.equal(opened, transaction.source.rowIndex);
    opened = null;
    const details = [];
    for (const destination of transaction.destinations) {
      renderForm(
        book,
        transaction,
        details,
        (item) => {
          adds++;
          details.push(item);
        },
        () => confirmations++,
      );
      await start();
      root = document.getElementById("cuenta-clara-root").shadowRoot;
      const previousAdds = adds,
        previousConfirmations = confirmations;
      root.querySelector("[data-action=fill]").click();
      await wait(() => root.textContent.includes("Datos cargados."));
      assert.equal(adds, previousAdds);
      assert.equal(confirmations, previousConfirmations);
      assert.equal(
        document.getElementById("periodo").value,
        destination.period,
      );
      assert.equal(
        document.getElementById("impuestoAjax").value,
        destination.tax,
      );
      assert.equal(
        document.getElementById("importe").value,
        nativeAmount(destination.amount),
      );
      assert.ok(root.querySelector("[data-native-slot]"));
      document.getElementById("Afectar").click();
      assert.equal(adds, previousAdds, "a synthetic click cannot transmit from the panel");
      root.querySelector("[data-action=original]").click();
      document.getElementById("Afectar").click();
      assert.equal(adds, previousAdds + 1);
    }
    renderForm(
      book,
      transaction,
      details,
      () => {},
      () => {
        confirmations++;
        apply(book, transaction);
      },
    );
    await start();
    const native = await readForm();
    assert.equal(native.remainder, 0);
    assert.equal(native.details.length, transaction.destinations.length);
    assert.match(
      document.getElementById("cuenta-clara-root").shadowRoot.textContent,
      /Confirmar cambios aplica/,
    );
    assert.equal(confirmations, operation);
    document.getElementById("native-confirm").click();
    assert.equal(confirmations, operation, "a synthetic click cannot confirm from the panel");
    document.getElementById("cuenta-clara-root").shadowRoot.querySelector("[data-action=original]").click();
    document.getElementById("native-confirm").click();
    assert.equal(confirmations, operation + 1);
    renderLedger(book);
    await start();
    await globalThis.__CCMA_DEMO_VIEW__.open();
    assert.equal(env.getIntent(), null);
    assert.match(
      document.getElementById("cuenta-clara-root").shadowRoot.textContent,
      /coincide con el reparto/,
    );
  }
  const final = snapshot(book);
  assert.equal(final.outstanding, 0);
  assert.equal(final.credit, 0);
  assert.equal(adds, 4);
  assert.equal(confirmations, 3);
  env.dom.window.close();
});

test("un pago sin conciliar no se marca como definitivo ni se usa como origen", async () => {
  const { dom } = environment();
  const book = reconciliationBook();
  renderLedger(book);
  const { account } = await readLedger();
  assert.equal(account.outstanding, 2313500);
  assert.equal(account.credit, 2310000);
  assert.equal(account.creditUnderReview, 10000);
  assert.equal(account.sources.some((s) => s.period === "08/2030"), false);
  assert.deepEqual(account.pendingPayments, [{ period: "08/2030", amount: 310000 }]);
  await start();
  await globalThis.__CCMA_DEMO_VIEW__.open();
  const root = document.getElementById("cuenta-clara-root").shadowRoot;
  assert.match(root.textContent, /Pago pendiente de conciliaci.n/);
  assert.match(root.textContent, /08\/2030/);
  assert.match(root.textContent, /Intereses y otros accesorios/);
  assert.match(root.textContent, /diferencia te.rica/i);
  dom.window.close();
});
const shadow = () => document.getElementById("cuenta-clara-root").shadowRoot;
const action = (name) => shadow().querySelector('[data-action="' + name + '"]');

async function openDraft() {
  const env = environment(), book = initialBook();
  let opened = 0;
  renderLedger(book, () => opened++);
  await start();
  await globalThis.__CCMA_DEMO_VIEW__.open();
  action("prepare").click();
  await wait(() => action("origin"));
  action("origin").click();
  await wait(() => opened === 1);
  assert.ok(env.getIntent());
  return { env, book };
}

test("return with an unresolved draft has an explicit local-only recovery", async () => {
  const { env, book } = await openDraft();
  let openedAgain = 0;
  renderLedger(book, () => openedAgain++);
  await start();
  await globalThis.__CCMA_DEMO_VIEW__.open();
  const original = env.getIntent();
  assert.match(shadow().textContent, /no muestra cambios/);
  assert.equal(action("prepare"), null);
  assert.equal(action("discard-local"), null);
  action("ask-discard").click();
  await wait(() => action("cancel-discard"));
  assert.deepEqual(env.getIntent(), original);
  action("cancel-discard").click();
  await wait(() => action("review-pending"));
  assert.equal(action("discard-local"), null);
  assert.deepEqual(env.getIntent(), original);
  action("ask-discard").click();
  await wait(() => action("discard-local"));
  action("discard-local").click();
  await wait(() => env.getIntent() === null && action("prepare"));
  assert.equal(openedAgain, 0);
  action("prepare").click();
  await wait(() => action("origin"));
  action("origin").click();
  await wait(() => openedAgain === 1);
  env.dom.window.close();
});

test("an uncertain new calculation keeps the draft; a verified result clears it", async () => {
  const { env, book } = await openDraft();
  const draft = env.getIntent();
  const filtered = structuredClone(book);
  filtered.rows = filtered.rows.slice(6);
  renderLedger(filtered);
  await start();
  await globalThis.__CCMA_DEMO_VIEW__.open();
  assert.ok(action("review-pending"));
  assert.deepEqual(env.getIntent(), draft);
  assert.equal(action("prepare"), null);

  apply(book, draft.transaction);
  renderLedger(book);
  await start();
  await globalThis.__CCMA_DEMO_VIEW__.open();
  assert.match(shadow().textContent, /coincide con el reparto/);
  assert.equal(env.getIntent(), null);
  assert.equal(action("ask-discard"), null);
  env.dom.window.close();
});

test("an old proposal screen re-checks storage before it can open an origin", async () => {
  const env = environment(), book = initialBook();
  let opened = 0;
  renderLedger(book, () => opened++);
  await start();
  await globalThis.__CCMA_DEMO_VIEW__.open();
  action("prepare").click();
  await wait(() => action("origin"));
  action("origin").click();
  await wait(() => opened === 1);
  const draft = env.getIntent();
  await globalThis.__CCMA_DEMO_BRIDGE__("INTENT_CLEAR");
  await globalThis.__CCMA_DEMO_VIEW__.open();
  action("prepare").click();
  await wait(() => action("origin"));
  await globalThis.__CCMA_DEMO_BRIDGE__("INTENT_SET", draft);
  action("origin").click();
  await wait(() => action("ask-discard"));
  assert.equal(opened, 1);
  assert.deepEqual(env.getIntent(), draft);
  env.dom.window.close();
});


test("field filling waits for the new list and uses the exact native option value", async () => {
  const { dom } = environment();
  document.body.innerHTML = '<input id="periodo" value="09/2030"><input id="importe" value="1.00"><select id="impuestoAjax"><option value="020">020</option><option value="21">021</option></select><select id="conceptoAjax"><option value="019">019</option></select><select id="subconceptoAjax" disabled><option value="-1">...</option></select><input type="button" id="Afectar">';
  const get = (id) => document.getElementById(id);
  let adds = 0, fromFreshList = false;
  get("Afectar").onclick = () => adds++;
  get("impuestoAjax").onchange = () => setTimeout(() => {
    const field = get("conceptoAjax");
    field.innerHTML = '<option value="-1">...</option><option value="19">019</option>';
    fromFreshList = true;
  }, 75);
  get("conceptoAjax").onchange = () => {
    assert.ok(fromFreshList);
    const sub = get("subconceptoAjax");
    sub.disabled = false;
    sub.innerHTML = '<option value="-1">...</option><option value="19">019</option>';
  };
  await fillDestination({ period: "10/2030", tax: "021", concept: "019", subconcept: "019", amount: 1234 }, "01/12/2030");
  assert.deepEqual(["impuestoAjax", "conceptoAjax", "subconceptoAjax", "importe"].map((key) => get(key).value), ["21", "19", "19", "12.34"]);
  assert.equal(adds, 0);
  dom.window.close();
});

test("field filling stops on disabled, absent, conflicting, duplicate or stale options", async () => {
  for (const [taxSelected, options] of [
    ["021", '<option value="019" disabled>019</option>'],
    ["021", '<option value="051">051</option>'],
    ["021", '<option value="19">051</option>'],
    ["021", '<option value="019">019</option><option value="19">019</option>'],
    ["020", '<option value="019">019</option>'],
  ]) {
    const { dom } = environment();
    document.body.innerHTML = '<input id="periodo" value="10/2030"><input id="importe" value="1.00"><select id="impuestoAjax"><option>020</option><option>021</option></select><select id="conceptoAjax">' + options + '</select><select id="subconceptoAjax"><option>019</option></select><input type="button" id="Afectar">';
    document.getElementById("impuestoAjax").value = taxSelected;
    let adds = 0;
    document.getElementById("Afectar").onclick = () => adds++;
    await assert.rejects(
      fillDestination({ period: "10/2030", tax: "021", concept: "019", subconcept: "019", amount: 1234 }, "01/12/2030", { timeoutMs: 0 }),
      (error) => error instanceof DestinationFieldsError && /Concepto 019:/.test(error.message),
    );
    assert.equal(document.getElementById("importe").value, "1.00");
    assert.equal(adds, 0);
    dom.window.close();
  }
});


test("paired entries verify a real-shaped transfer when ARCA recalculates only destination interest", async () => {
  const { env, book } = await openDraft();
  const original = env.getIntent();
  apply(book, original.transaction);
  const destination = original.transaction.destinations[0];
  let tax = "";
  const end = book.rows.findIndex((r) => {
    if (r.cells[3]) tax = r.cells[3];
    return r.cells[2] === destination.period && tax === destination.tax && r.cells[6] === "Saldo";
  });
  assert.ok(end >= 0);
  const interest = 75;
  const ending = book.rows[end].cells;
  const net = cents(ending[10]) - interest;
  ending[10] = net < 0 ? "(" + formatNative(net) + ")" : formatNative(net);
  book.rows.splice(end, 0, movement(destination.period, destination.tax, "051",
    "Intereses Resarcitorios", book.calculationDate, interest));
  book.rows = book.rows.map((r, index) => ({ ...r, index }));
  renderLedger(book);
  await start();
  await globalThis.__CCMA_DEMO_VIEW__.open();
  assert.match(shadow().textContent, /coincide con el reparto/);
  assert.match(shadow().textContent, /recalcul.* intereses/);
  assert.equal(env.getIntent(), null);
  env.dom.window.close();
});



test("panel admite un ajuste 024 íntegro, sin asumir que ARCA acepta los destinos", async () => {
  const { panelEligible, propose } = await import("../src/planner.js");
  const fixture = snapshot(initialBook());
  const source = fixture.sources.find(s => s.tax === "024" && s.subconcept === "078");
  const [tax, retirement] = ["020", "021"].map(id => fixture.obligations.find(o => o.tax === id && o.kind === "capital"));
  const transaction = { source, destinations: [{...tax, amount: 300000}, {...retirement, amount: source.amount - 300000}] };
  assert.ok(panelEligible(transaction));
  assert.equal(panelEligible({...transaction, destinations: transaction.destinations.slice(0, 1)}), false);
  assert.equal(panelEligible({...transaction, source: {...source, subconcept: "099"}}), false);
  assert.ok(propose(fixture).transactions.some(t => t.source.subconcept === "078"));
});
