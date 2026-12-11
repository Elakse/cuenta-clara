import {
  clean,
  normalized,
  cents,
  snapshot,
  nativeAmount,
  periodKey,
} from "./domain.js";
const tableNamed = (name) =>
  [...document.querySelectorAll("table")].find(
    (t) => normalized(t.rows[0]?.cells[0]?.innerText) === normalized(name) ||
      (name === "Pago destino" && /ORA-\d+/i.test(t.rows[0]?.cells[0]?.innerText || "") &&
        normalized(t.rows[1]?.cells[0]?.innerText) === normalized(name)),
  );
const rowsOf = (table) =>
  [...(table?.rows || [])].map((r) =>
    [...r.cells].map((c) => clean(c.innerText)),
  );
function readOriginal(callback) {
  const active = document.documentElement.classList.contains(
    "cuenta-clara-active",
  );
  if (active) document.documentElement.classList.remove("cuenta-clara-active");
  try {
    return callback();
  } finally {
    if (active) document.documentElement.classList.add("cuenta-clara-active");
  }
}
async function identity() {
  if (
    ["localhost", "127.0.0.1"].includes(location.hostname) &&
    document.body.dataset.ccmaDemo === "true"
  )
    return "demo-account";
  const text = readOriginal(() => document.body.innerText);
  const fiscal = text.match(/CUIT\s*:\s*(\d{2}-?\d{8}-?\d)/i)?.[1];
  if (!fiscal) throw new Error("No se pudo reconocer al contribuyente.");
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(fiscal.replaceAll("-", "")),
  );
  return [...new Uint8Array(bytes)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
export function context() {
  if (
    ["localhost", "127.0.0.1"].includes(location.hostname) &&
    document.body.dataset.ccmaDemo === "true"
  )
    return document.body.dataset.screen || "ledger";
  if (
    location.origin !== "https://servicios2.afip.gob.ar" ||
    !location.pathname.startsWith("/tramites_con_clave_fiscal/ccam/")
  )
    return "unknown";
  if (/\/P04_ctacte\.asp$/i.test(location.pathname)) return "ledger";
  if (/\/carga_reafectacion\.asp$/i.test(location.pathname)) return "form";
  return "unknown";
}
export async function readLedger() {
  const accountIdentity = await identity();
  return readOriginal(() => {
    const ledger = [...document.querySelectorAll("table")].find(
      (t) =>
        t.rows[0]?.cells.length === 11 &&
        normalized(t.rows[0].cells[6]?.innerText) === "descripcion",
    );
    if (!ledger)
      throw new Error(
        "La tabla de ARCA cambió o todavía no terminó de cargar.",
      );
    const expected = [
      "",
      "detalle",
      "periodo",
      "impuesto",
      "concepto",
      "subcpto",
      "descripcion",
      "fecha movimiento",
      "debe",
      "haber",
      "saldo",
    ];
    if (
      [...ledger.rows[0].cells].some(
        (cell, index) => normalized(cell.innerText) !== expected[index],
      )
    )
      throw new Error(
        "Cambió el orden de las columnas de ARCA. Se detuvo la lectura para evitar confundir importes o códigos.",
      );
    const body = document.body.innerText;
    const calculationDate = body.match(
      /FECHA DE C[ÁA]LCULO\s*:\s*(\d{2}\/\d{2}\/\d{4})/i,
    )?.[1];
    const from = document.querySelector("#perDesde1")?.value,
      to = document.querySelector("#perHasta1")?.value;
    if (!from || !to || !calculationDate)
      throw new Error("No se reconoce el alcance del cálculo.");
    const sources = new Map();
    const rows = [...ledger.rows]
      .slice(1)
      .filter(
        (r) =>
          r.getClientRects().length > 0 &&
          getComputedStyle(r).visibility !== "hidden",
      )
      .map((r, index) => {
        const img = r.querySelector('img[title="Reafectar"]');
        if (img) sources.set(`row:${index}`, img);
        return {
          index,
          cells: [...r.cells].map((c) => clean(c.innerText)),
          eligible: !!img,
        };
      });
    const result = snapshot({
      identity: accountIdentity,
      calculationDate,
      range: {
        from,
        to,
        tax: document.querySelector("#tipoMov")?.value,
        type: document.querySelector("#MonoAut")?.value,
      },
      rows,
    });
    return { account: result, sourceNodes: sources };
  });
}
export async function readForm() {
  return readFormNow(await identity());
}
export function readFormNow(accountIdentity) {
  return readOriginal(() => {
    const origin = rowsOf(tableNamed("Pago origen efectuado")),
      destination = rowsOf(tableNamed("Pago destino"));
    if (!origin.length || !destination.length)
      throw new Error("El formulario no tiene la estructura conocida.");
    const adjacent = (rows, label) => {
      for (const row of rows) {
        const i = row.findIndex((c) => normalized(c) === normalized(label));
        if (i >= 0) return row[i + 1];
      }
      return undefined;
    };
    const detailTable = tableNamed("Detalle de cambios"),
      detailRows = rowsOf(detailTable);
    const headers = detailRows.find((r) =>
      r.some((c) => normalized(c) === "subconcepto"),
    );
    const column = (name) => headers?.findIndex((c) => normalized(c) === name);
    const details = headers
      ? detailRows
          .slice(detailRows.indexOf(headers) + 1)
          .filter(
            (r) =>
              r.length === headers.length &&
              /^\d{3,4}$/.test(r[column("impuesto")]),
          )
          .map((r) => ({
            tax: r[column("impuesto")],
            concept: r[column("concepto")],
            subconcept: r[column("subconcepto")],
            period: r[column("periodo")],
            amount: cents(r[column("importe")]),
          }))
      : [];
    const inlineError = (destination || []).flat().find((value) => /ORA-\d+/i.test(value)) || "";
    return {
      inlineError,
      identity: accountIdentity,
      period: adjacent(origin, "PERIODO:"),
      tax: adjacent(origin, "IMPUESTO:"),
      concept: adjacent(origin, "CONCEPTO:"),
      subconcept: adjacent(origin, "SUBCONCEPTO:"),
      date: adjacent(origin, "FECHA:"),
      original: cents(adjacent(origin, "IMPORTE:")),
      applied: cents(adjacent(destination, "IMPORTE APLICADO AL PAGO ORIGEN")),
      credit: cents(adjacent(destination, "SALDO ACREEDOR")),
      remainder: cents(adjacent(destination, "REMANENTE A REAFECTAR")),
      details,
      hasAdd: !!document.querySelector("input#Afectar[type=button]"),
      hasConfirm: [
        ...document.querySelectorAll("input[type=button],input[type=submit],button"),
      ].some((e) => /confirmar/i.test(e.value || e.textContent)),
    };
  });
}
export function openSource(sourceNodes, source) {
  const img = sourceNodes.get(source.id);
  if (!img?.isConnected || img.title !== "Reafectar")
    throw new Error("El origen cambió. Volvé a leer la cuenta.");
  img.click();
}
const keyOf = (d) => `${d.period}|${d.tax}|${d.concept}|${d.subconcept}`;
export function nextDestination(form, transaction) {
  const remaining = transaction.destinations.map((d) => ({ ...d }));
  for (const item of form.details) {
    const candidate = remaining.find(
      (d) => keyOf(d) === keyOf(item) && d.amount === item.amount,
    );
    if (!candidate)
      return {
        error:
          "Hay destinos nativos distintos de la propuesta. Revisalos en ARCA.",
      };
    remaining.splice(remaining.indexOf(candidate), 1);
  }
  if (form.remainder !== remaining.reduce((sum, d) => sum + d.amount, 0))
    return {
      error: "El remanente nativo no coincide con los destinos pendientes.",
    };
  return { destination: remaining[0] || null };
}
const labels = { impuestoAjax: "Impuesto", conceptoAjax: "Concepto", subconceptoAjax: "Subconcepto" };
const sameCode = (a, b) =>
  /^\d{1,4}$/.test(a) && /^\d{1,4}$/.test(b) && Number(a) === Number(b);

function nativeOption(id, code) {
  const field = document.getElementById(id);
  if (field?.tagName !== "SELECT" || field.matches(":disabled")) return null;
  const options = [...field.options].filter((option) => {
    if (option.disabled || option.hidden || option.closest("optgroup")?.disabled ||
        option.closest("optgroup")?.hidden || !sameCode(option.value, code)) return false;
    const labelCode = option.label.trim().match(/^(\d{1,4})(?=$|[\s:\-\u2013\u2014])/);
    return !labelCode || sameCode(labelCode[1], code);
  });
  return options.length === 1 ? { field, value: options[0].value } : null;
}

export class DestinationFieldsError extends Error {}
async function waitOption(id, code, ready = () => true, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  do {
    const match = ready() && nativeOption(id, code);
    if (match) return match;
    if (Date.now() >= deadline) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  } while (true);
  const field = document.getElementById(id);
  const reason = !field || field.matches(":disabled") || !ready()
    ? "ARCA no terminó de actualizar la lista"
    : "ARCA no mostró una opción habilitada e inequívoca";
  throw new DestinationFieldsError(labels[id] + " " + code + ": " + reason +
    ". No se agregó ningún destino.");
}

function watchSelect(id) {
  const initial = document.getElementById(id);
  let changed = false;
  const observer = new document.defaultView.MutationObserver(() => { changed = true; });
  if (initial) observer.observe(initial, {
    childList: true, subtree: true, characterData: true, attributes: true,
    attributeFilter: ["disabled", "value", "label", "hidden"],
  });
  return {
    ready() {
      if (observer.takeRecords().length) changed = true;
      return changed || document.getElementById(id) !== initial;
    },
    stop: () => observer.disconnect(),
  };
}
function assign(field, value) {
  field.value = value;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  field.dispatchEvent(new Event("change", { bubbles: true }));
}
export async function fillDestination(destination, calculationDate, { timeoutMs = 10000 } = {}) {
  const currentPeriod = calculationDate.slice(3);
  if (periodKey(destination.period) > periodKey(currentPeriod))
    throw new DestinationFieldsError("El destino es posterior al mes habilitado.");
  const period = document.getElementById("periodo");
  if (!period || !document.getElementById("importe") || !document.getElementById("Afectar"))
    throw new DestinationFieldsError("Cambió el formulario.");
  // Only field entry. Never click Agregar, Cancelar or Confirmar here.
  const concepts = watchSelect("conceptoAjax");
  try {
    const periodChanged = period.value !== destination.period;
    if (periodChanged) assign(period, destination.period);
    const tax = await waitOption("impuestoAjax", destination.tax, undefined, timeoutMs);
    const taxChanged = tax.field.value !== tax.value;
    if (periodChanged || taxChanged || !nativeOption("conceptoAjax", destination.concept))
      assign(tax.field, tax.value);
    const concept = await waitOption("conceptoAjax", destination.concept,
      periodChanged || taxChanged ? concepts.ready : undefined, timeoutMs);
    const subconcepts = watchSelect("subconceptoAjax");
    try {
      const conceptChanged = concept.field.value !== concept.value;
      if (conceptChanged || !nativeOption("subconceptoAjax", destination.subconcept))
        assign(concept.field, concept.value);
      const sub = await waitOption("subconceptoAjax", destination.subconcept,
        conceptChanged ? subconcepts.ready : undefined, timeoutMs);
      if (sub.field.value !== sub.value) assign(sub.field, sub.value);
    } finally {
      subconcepts.stop();
    }
  } finally {
    concepts.stop();
  }
  const validSelection = () =>
    document.getElementById("periodo")?.value === destination.period &&
    [["impuestoAjax", destination.tax], ["conceptoAjax", destination.concept],
     ["subconceptoAjax", destination.subconcept]].every(([id, code]) => {
      const option = nativeOption(id, code);
      return option && option.field.value === option.value;
    });
  const changed = "ARCA cambió un dato durante la carga. No se agregó ningún destino.";
  const money = document.getElementById("importe");
  if (!money || !validSelection()) throw new DestinationFieldsError(changed);
  assign(money, nativeAmount(destination.amount));
  if (!validSelection() || document.getElementById("importe")?.value !== nativeAmount(destination.amount))
    throw new DestinationFieldsError(changed);
  return true;
}

export function destinationFieldsMatch(destination) {
  if (!destination) return false;
  return document.getElementById("periodo")?.value === destination.period &&
    [["impuestoAjax", destination.tax], ["conceptoAjax", destination.concept],
     ["subconceptoAjax", destination.subconcept]].every(([id, code]) => {
      const selected = nativeOption(id, code);
      return selected && selected.field.value === selected.value;
    }) && document.getElementById("importe")?.value === nativeAmount(destination.amount);
}

// Show the native control, but never invoke or focus a fiscal action.
export function nativeAction(action) {
  const nodes = action === "add"
    ? [...document.querySelectorAll("input#Afectar[type=button]")]
    : [...document.querySelectorAll('button,input[type=button],input[type=submit]')]
      .filter((el) => /^confirmar cambios(?: simulados| ficticios)?$/i.test(clean(el.value || el.textContent)));
  const visible = nodes.filter((el) => el.getClientRects().length && !el.matches(":disabled"));
  if (visible.length !== 1) throw new Error("No encontré el botón de ARCA. Revisá la pantalla original.");
  return visible[0];
}
