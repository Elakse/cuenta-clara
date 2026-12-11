import { initialBook, reconciliationBook, headers, formatNative, movement } from "./book.js";
import { cents, snapshot } from "../src/domain.js";
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const reviewCase = new URLSearchParams(location.search).get("caso") === "conciliacion";
const storagePrefix = reviewCase ? "ccma-demo:conciliacion:" : "ccma-demo:";
const get = (key, fallback) => {
  try {
    return JSON.parse(sessionStorage.getItem(`${storagePrefix}${key}`)) ?? fallback;
  } catch {
    return fallback;
  }
};
const put = (key, value) =>
  sessionStorage.setItem(`${storagePrefix}${key}`, JSON.stringify(value));
globalThis.__CCMA_DEMO_BRIDGE__ = (type, value) => {
  if (type === "INTENT_GET") return get("intent", null);
  if (type === "INTENT_SET") {
    put("intent", value);
    return true;
  }
  if (type === "INTENT_CLEAR") {
    sessionStorage.removeItem(`${storagePrefix}intent`);
    return true;
  }
};
const book = get("book", reviewCase ? reconciliationBook() : initialBook()),
  native = document.getElementById("native");
const table = (rows) =>
  `<table><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
function ledger() {
  native.innerHTML = `<h1>CCMA · pantalla ficticia</h1><p class="demo-label">Simulación local. Ningún botón se conecta con ARCA.</p><p>FECHA DE CÁLCULO: ${book.calculationDate}</p><div><label>Desde <input id="perDesde1" value="${esc(book.range.from)}"></label><label>Hasta <input id="perHasta1" value="${esc(book.range.to)}"></label><select id="tipoMov"><option>Todos</option></select><select id="MonoAut"><option>Todos</option></select></div>${table([headers.map(esc), ...book.rows.map((r) => r.cells.map((c, index) => (index === 1 && r.eligible ? `<img title="Reafectar" alt="Reafectar" data-row="${r.index}" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M4 4h12v16H4zM10 13l8-8 3 3-8 8-4 1z' fill='none' stroke='%23222'/%3E%3C/svg%3E">` : esc(c))))])}<button id="reset-demo">Reiniciar simulación</button>`;
  native.querySelectorAll("img[title=Reafectar]").forEach((img) =>
    img.addEventListener("click", () => {
      put("draft", { row: Number(img.dataset.row), details: [] });
      location.href = "form.html" + location.search;
    }),
  );
  document.getElementById("reset-demo").onclick = () => {
    for (const key of ["book", "draft", "intent"])
      sessionStorage.removeItem(`${storagePrefix}${key}`);
    location.reload();
  };
}
function form() {
  const draft = get("draft", null),
    source = book.rows.find((r) => r.index === draft?.row);
  if (!source) {
    native.innerHTML = '<a href="index.html">Volver al cálculo</a>';
    return;
  }
  const c = source.cells,
    original = cents(c[9]),
    allocated = draft.details.reduce((sum, d) => sum + d.amount, 0),
    remainder = original - allocated;
  const account = snapshot(book),
    group = account.groups.find((g) => g.period === c[2] && g.tax === c[3]);
  native.innerHTML = `<h1>ARCA ficticia · reafectación</h1><p class="demo-label">Esta simulación supone fuentes completas, varios destinos y remanente cero. No demuestra reglas de ARCA.</p>${table([["Pago origen efectuado"], ["IMPUESTO:", esc(c[3]), "CONCEPTO:", esc(c[4])], ["PERIODO:", esc(c[2]), "SUBCONCEPTO:", esc(c[5])], ["IMPORTE:", formatNative(original), "FECHA:", esc(c[7])]])}${table([["Pago destino"], ["PERIODO:", '<input id="periodo" name="periodo" value="' + esc(c[2]) + '">'], ["IMPUESTO:", '<select id="impuestoAjax"><option value="-1">...</option><option>020</option><option>021</option><option>024</option></select>', "CONCEPTO:", '<select id="conceptoAjax" disabled><option value="-1">...</option></select>', "SUBCONCEPTO:", '<select id="subconceptoAjax" disabled><option value="-1">...</option></select>'], ["IMPORTE:", '<input id="importe" name="importe" value="' + (remainder / 100).toFixed(2) + '">', "IMPORTE APLICADO AL PAGO ORIGEN", "0.00"], ["SALDO ACREEDOR", formatNative(group.credit)], ["REMANENTE A REAFECTAR", formatNative(remainder)], ['<input type="button" id="Afectar" value="Agregar">']])}${table([["Detalle de cambios"], ["", "Impuesto", "Concepto", "Subconcepto", "Período", "Importe", "Saldo", "Borrar"], ...draft.details.map((d) => ["", esc(d.tax), esc(d.concept), esc(d.subconcept), esc(d.period), formatNative(d.amount), "", ""]), ...(!draft.details.length ? [["No se encontraron datos."]] : [])])}<div class="native-actions">${draft.details.length && remainder === 0 ? '<button id="confirm-demo">Confirmar cambios simulados</button>' : ""}<button id="cancel-demo">Cancelar simulación</button></div>`;
  const tax = document.getElementById("impuestoAjax"),
    concept = document.getElementById("conceptoAjax"),
    sub = document.getElementById("subconceptoAjax");
  tax.onchange = () => {
    concept.innerHTML = '<option value="-1">...</option><option>019</option>';
    concept.disabled = false;
    sub.innerHTML = '<option value="-1">...</option>';
    sub.disabled = true;
  };
  concept.onchange = () => {
    sub.innerHTML = '<option value="-1">...</option><option>019</option>';
    sub.disabled = false;
  };
  document.getElementById("Afectar").onclick = () => {
    try {
      const amount = cents(document.getElementById("importe").value, {
        empty: false,
      });
      if (
        amount <= 0 ||
        amount > remainder ||
        [tax, concept, sub].some((f) => f.value === "-1")
      )
        throw new Error("Destino incompleto o importe inválido.");
      draft.details.push({
        period: document.getElementById("periodo").value,
        tax: tax.value,
        concept: concept.value,
        subconcept: sub.value,
        amount,
      });
      put("draft", draft);
      location.reload();
    } catch (error) {
      alert(error.message);
    }
  };
  document.getElementById("cancel-demo").onclick = () => {
    sessionStorage.removeItem(`${storagePrefix}draft`);
    location.href = "index.html" + location.search;
  };
  document.getElementById("confirm-demo")?.addEventListener("click", () => {
    source.eligible = false;
    const additions = [
      {
        period: c[2],
        tax: c[3],
        row: movement(
          c[2],
          c[3],
          c[5],
          "Débito Reimput simulado",
          book.calculationDate,
          original,
        ),
      },
      ...draft.details.map((d) => ({
        period: d.period,
        tax: d.tax,
        row: movement(
          d.period,
          d.tax,
          d.subconcept,
          "Crédito Reimput simulado",
          c[7],
          0,
          d.amount,
        ),
      })),
    ];
    for (const addition of additions) {
      let taxContext = null;
      const end = book.rows.findIndex((r) => {
        if (r.cells[3]) taxContext = r.cells[3];
        return (
          r.cells[6] === "Saldo" &&
          r.cells[2] === addition.period &&
          taxContext === addition.tax
        );
      });
      if (end < 0) throw new Error("Destino no existente en el simulador");
      book.rows.splice(end, 0, addition.row);
    }
    let net = 0;
    for (const row of book.rows) {
      if (row.cells[6] === "Saldo") {
        row.cells[10] = net < 0 ? `(${formatNative(net)})` : formatNative(net);
        net = 0;
      } else net += cents(row.cells[9]) - cents(row.cells[8]);
    }
    book.rows = book.rows.map((r, index) => ({ ...r, index }));
    put("book", book);
    sessionStorage.removeItem(`${storagePrefix}draft`);
    location.href = "index.html" + location.search;
  });
}
if (document.body.dataset.screen === "form") form();
else ledger();
const { start } = await import("../src/main.js");
await start();
if (document.body.dataset.screen !== "form")
  await globalThis.__CCMA_DEMO_VIEW__?.open();
