import { amount, clean } from "./domain.js";
const escape = (text) =>
  String(text ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const taxName = (tax) =>
  ({
    "020": "Impuesto integrado",
    "021": "Aporte jubilatorio",
    "024": "Obra social",
  })[tax] || `Impuesto ${tax}`;
const arrow =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5"/></svg>';
export class View {
  constructor(css, onAction) {
    this.host = document.createElement("div");
    this.host.id = "cuenta-clara-root";
    this.root = this.host.attachShadow({ mode: "open" });
    this.root.innerHTML = `<style>${css}</style><div class="surface"></div>`;
    document.body.append(this.host);
    this.surface = this.root.querySelector(".surface");
    this.root.addEventListener("click", (e) => {
      const button = e.target.closest("[data-action]");
      if (button && !button.disabled) {
        e.preventDefault();
        onAction(button.dataset.action);
      }
    });
  }
  mode(mode) {
    this.host.dataset.mode = mode;
    document.documentElement.classList.toggle(
      "cuenta-clara-active",
      mode === "account",
    );
  }
  launch() {
    this.mode("launcher");
    this.surface.innerHTML =
      '<button class="launcher" data-action="open" aria-label="Abrir Cuenta clara"><span class="brand-mark">c.</span><span>Cuenta clara</span></button>';
  }
  heading(extra = "") {
    return `<header><a class="brand" href="#" data-action="refresh"><span class="brand-mark">c.</span>cuenta clara<span class="product">CCMA</span></a><div class="header-actions">${extra}<button class="text-button" data-action="original">Ver ARCA original ${arrow}</button></div></header>`;
  }
  account(account, plan, { review = false, note = "", status = "", pending: pendingDraft = null, assisted = () => true } = {}) {
    this.mode("account");
    const covered = plan?.coverage || 0,
      total = account.outstanding;
    const groups = account.groups.filter((g) => g.outstanding > 0);
    const pending = account.pendingPayments || [];
    const pendingNotice = pending.length
      ? `<div class="notice" role="status"><strong>Pago pendiente de conciliación</strong><br>${pending.map((p) => `${escape(p.period)} · ${amount(p.amount)}`).join("<br>")}<br>ARCA aún no lo confirmó. No usamos esos grupos como origen.${account.creditUnderReview ? " Saldo a favor en revisión: " + amount(account.creditUnderReview) + "." : ""}</div>`
      : "";
    const accessories = account.obligations.filter((o) => o.kind === "accessory").reduce((sum, o) => sum + o.pending, 0);
    const errors = account.issues.length
      ? `<div class="notice error">${account.issues.map(escape).join("<br>")}</div>`
      : "";
    const recovery = pendingDraft
      ? `<section class="notice pending-draft" aria-label="Propuesta anterior pendiente"><strong>Hay una propuesta anterior sin verificar.</strong><p>${escape(pendingDraft.message)} Si usaste Agregar o Confirmar, verificá el resultado en ARCA antes de intentar otra vez.</p>${pendingDraft.confirmDiscard ? `<p>Esto solo borra el borrador de Cuenta clara. No borra ni revierte cambios en ARCA. Continuá solo si ya revisaste el resultado.</p><div class="recovery-actions"><button class="primary" data-action="discard-local">Descartar solo el borrador local</button><button class="text-button" data-action="cancel-discard">Conservar borrador</button></div>` : `<div class="recovery-actions"><button class="primary" data-action="review-pending">Volver a leer el cálculo</button><button class="text-button" data-action="ask-discard">Descartar borrador local…</button></div>`}</section>`
      : "";
    const hasAssisted = plan.transactions.some(assisted);
    const transactionMarkup = review
      ? `<section class="review"><div class="section-title"><h2>Así quedaría el reparto</h2><button class="text-button" data-action="back">Volver</button></div>${plan.transactions.map((t, i) => `<div class="transaction"><div class="source-line"><span class="number">${i + 1}</span><div><strong>${escape(t.source.period)} · ${escape(taxName(t.source.tax))}</strong><small>${escape(t.source.description)}</small>${assisted(t) ? "" : '<small>Este tipo de movimiento requiere revisión aparte.</small>'}</div><b>${amount(t.source.amount)}</b></div><div class="destination-lines">${t.destinations.map((d) => `<div>${arrow}<span>${escape(d.period)} · ${escape(taxName(d.tax))}</span><strong>${amount(d.amount)}</strong></div>`).join("")}</div></div>`).join("")}<div class="review-foot">Las fuentes se proponen completas. Cada origen se revisa en ARCA antes de cargar un destino.${plan.transactions.some((t) => t.source.tax === "024" || t.destinations.some((d) => d.tax === "024")) ? " La compatibilidad de cada cruce se comprueba con las opciones y la respuesta de ARCA." : ""}</div>${hasAssisted ? '<button class="primary" data-action="origin">Preparar primer movimiento ' + arrow + '</button>' : '<p class="notice">No hay movimientos listos para carga asistida. El saldo a favor no se perdió; revisá qué trámite corresponde antes de moverlo.</p>'}</section>`
      : "";
    this.surface.innerHTML = `<div class="account-shell">${this.heading('<button class="icon-button" data-action="refresh" aria-label="Actualizar cuenta">↻</button>')}<main>${recovery}<div class="eyebrow">TU CUENTA EN ARCA <span>${escape(account.calculationDate)}</span></div><div class="hero"><div class="hero-copy"><h1>${total === 0 ? (pending.length ? "Falta conciliar." : "Todo en orden.") : account.credit >= total ? "El saldo está.<br>Falta acomodarlo." : "Reimputá tu saldo."}</h1><p>${total === 0 ? (pending.length ? "El cálculo no muestra deuda, pero ARCA todavía no confirmó todos los pagos." : "No hay obligaciones pendientes en este cálculo.") : account.overdueKnown && account.overdue === 0 ? "Estas obligaciones todavía no vencieron. Podés revisar cómo cubrirlas con tu saldo." : "Hay obligaciones pendientes que podemos revisar con tu saldo disponible."}</p><div class="hero-actions">${pendingDraft ? '<span class="quiet">Revisá la propuesta anterior antes de abrir otra.</span>' : `<button class="primary" data-action="prepare" ${total === 0 || account.issues.length ? "disabled" : ""}>${review ? "Actualizar propuesta" : "Ver qué se puede mover"} ${arrow}</button><span class="quiet">Vos revisás antes de mover.</span>`}</div></div></div>${errors}${pendingNotice}${note ? `<div class="notice ${status === "error" ? "error" : "success"}" role="status">${escape(note)}</div>` : ""}<div class="financial-line"><div><span>Por cubrir</span><strong>${amount(total)}</strong><small>${!account.overdueKnown ? "Vencimientos a revisar" : account.overdue > 0 ? amount(account.overdue) + " vencidos" : "Sin deuda vencida en este cálculo"}</small>${accessories ? `<small>Cuota: ${amount(total - accessories)} · Intereses y otros accesorios: ${amount(accessories)}</small>` : ""}</div><div><span>Saldo a favor</span><strong class="mint">${amount(account.credit)}</strong><small>${account.groups.filter((g) => g.credit > 0).length} grupos con crédito</small></div><div><span>${review ? "En esta propuesta" : "Diferencia teórica"}</span><strong>${amount(review ? covered : Math.max(0, total - account.credit))}</strong><small>${review ? amount(plan.remaining) + " quedarían por cubrir" : "Comparación de totales, no es un pago sugerido"}</small></div></div><div class="lower-grid ${review ? "with-proposal" : ""}"><section class="obligations"><div class="section-title"><h2>${total === 0 ? (pending.length ? "Pagos en revisión" : "Cuenta al día") : "Lo que falta cubrir"}</h2><span>${groups.length} obligaciones</span></div>${groups.map((g) => `<div class="obligation"><div class="tax-code">${escape(g.tax)}</div><div class="obligation-name"><strong>${escape(taxName(g.tax))}</strong><small>${escape(g.period)}</small><div class="mini-track"><span style="width:${total ? Math.round((g.outstanding / total) * 100) : 0}%"></span></div></div><strong class="obligation-amount">${amount(g.outstanding)}</strong></div>`).join("") || '<div class="empty-state">No hay deuda en este cálculo.</div>'}</section>${
      transactionMarkup ||
      `<section class="credit-section"><div class="section-title"><h2>De dónde sale el saldo</h2></div>${
        account.groups
          .filter((g) => g.credit > 0)
          .map(
            (g) =>
              `<div class="credit-row"><div><strong>${escape(taxName(g.tax))}</strong><small>${escape(g.period)} · ${g.pendingPayment ? "En conciliación" : g.sources.length + " pagos ofrecidos"}</small></div><strong>${amount(g.credit)}</strong></div>`,
          )
          .join("") ||
        '<div class="empty-state">No hay saldo a favor en este cálculo.</div>'
      }<p class="caption">Los pagos ofrecidos comparten el saldo de su grupo.</p></section>`
    }</div></main><footer><span>Cálculo ${escape(account.range.from)} — ${escape(account.range.to)} · ${escape(account.range.tax === "0" || account.range.tax === "Todos" ? "Todos los impuestos" : account.range.tax || "Filtro de ARCA")}</span><span>${document.body.dataset.ccmaDemo === "true" ? "Simulación · datos ficticios" : "Datos locales · tu sesión de ARCA"}</span></footer></div>`;
  }
  assistant(content) {
    this.mode("assistant");
    this.surface.innerHTML = `<aside class="assistant" aria-label="Cuenta clara"><div class="assistant-heading"><span class="brand"><span class="brand-mark">c.</span>cuenta clara</span><button type="button" class="icon-button" data-action="original" aria-label="Ocultar ayuda">&times;</button></div><div class="assistant-body" role="region" aria-label="Detalle de la asistencia" tabindex="0">${content}</div></aside>`;
  }

  form(form, intent, { block = "", next = null, note = "", busy = false, ready = false, dock = "" } = {}) {
    const source = intent.transaction.source;
    const approved = !block && !next && form.hasConfirm;
    const step = block ? "Revisión necesaria" : approved ? "Aplicar el reparto" : ready ? "Revisá y agregá" : "Prepará el destino";
    const targets = intent.transaction.destinations.map((d) =>
      `<li><div><strong>${escape(d.period)} · ${escape(taxName(d.tax))}</strong><small>${escape(d.tax)} / ${escape(d.concept)} / ${escape(d.subconcept)}</small></div><b>${amount(d.amount)}</b></li>`
    ).join("");
    const slot = '<div data-native-slot class="native-slot" role="status"></div>';
    const action = block
      ? `<p class="notice error" role="alert">${escape(block)}</p>`
      : approved && dock === "confirm"
        ? slot + '<p class="move-help">Confirmar cambios aplica este reparto en ARCA. Después verificamos qué quedó registrado.</p>'
        : next && ready && dock === "add"
          ? slot + `<p class="move-help">Vas a agregar ${amount(next.amount)} a ${escape(next.period)} · ${escape(taxName(next.tax))}. Todavía no se mueve el saldo.</p>`
          : next
            ? `<button class="primary" data-action="fill" ${busy ? "disabled" : ""}>${busy ? "Esperando los campos de ARCA." : "Preparar siguiente destino"} ${arrow}</button><p class="move-help">Completa el formulario sin enviar.</p>`
            : '<p class="notice" role="status">ARCA todavía no muestra un control de confirmación válido.</p>';
    this.assistant(`<div class="move-flow">
      <p class="eyebrow">${step}</p><h2>${amount(source.amount)}</h2>
      <div class="move-route"><span>Desde</span><strong>${escape(form.period)} · ${escape(taxName(form.tax))}</strong><span>Hacia</span><ul>${targets}</ul></div>
      ${action}${note ? `<p class="notice" role="status">${escape(note)}</p>` : ""}
      <details class="move-options"><summary>Detalles y opciones</summary>
        <p class="move-help">Pago original: ${amount(form.original)} · Aplicado al origen: ${amount(form.applied)} · Remanente: ${amount(form.remainder)}</p>
        <button class="text-button" data-action="check-form">Volver a leer formulario</button>
        <button class="text-button" data-action="stop">Descartar asistencia</button>
      </details>
    </div>`);
  }
  error(message) {
    this.assistant(`<h2>No podemos seguir todavía.</h2><p>${escape(clean(message))}</p><button class="primary" data-action="original">Volver a ARCA</button>`);
  }
}
