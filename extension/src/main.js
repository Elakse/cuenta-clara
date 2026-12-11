import {
  context,
  readLedger,
  readForm,
  openSource,
  nextDestination,
  fillDestination,
  DestinationFieldsError,
  destinationFieldsMatch,
  readFormNow,
  nativeAction,
} from "./adapter.js";
import { amount, verifyTransaction } from "./domain.js";
import { propose, canFillOrigin, panelEligible } from "./planner.js";
import { dockAction } from "./dock.js";
import { View } from "./view.js";
export async function start() {
  if (document.getElementById("cuenta-clara-root") || context() === "unknown")
    return;
  const demo =
    ["localhost", "127.0.0.1"].includes(location.hostname) &&
    document.body.dataset.ccmaDemo === "true";
  const resource = (path) =>
    demo
      ? new URL(path, import.meta.url)
      : chrome.runtime.getURL(`src/${path}`);
  const css = await (await fetch(resource("theme.css"))).text();
  const originalStyle = document.createElement("style");
  originalStyle.textContent =
    "html.cuenta-clara-active>body>:not(#cuenta-clara-root){display:none!important}html.cuenta-clara-active>body{overflow:hidden!important}";
  document.head.append(originalStyle);
  const bridge = async (type, value) => {
    if (demo) return globalThis.__CCMA_DEMO_BRIDGE__(type, value);
    const result = await chrome.runtime.sendMessage({ type, value });
    if (!result?.ok)
      throw new Error(
        "No se pudo conservar la propuesta durante la navegación.",
      );
    return result.value;
  };
  let current = null,
    plan = null,
    intent = await bridge("INTENT_GET"),
    isOpen = false,
    busy = false,
    undock = () => {},
    submitted = false,
    lastResult = "";
  // Ignore overlapping clicks while reading CCMA or updating the local draft.
  let acting = false;
  async function dispatch(action) {
    if (acting) return;
    acting = true;
    try {
      await act(action);
    } catch (error) {
      undock();
      view.error(error.message);
    } finally {
      acting = false;
    }
  }
  const view = new View(css, dispatch);
  const restore = () => {
    undock();
    isOpen = false;
    view.launch();
  };
  const assisted = (transaction) => demo || panelEligible(transaction);
  const formState = (form, transaction) => {
    const progress = nextDestination(form, transaction);
    const allowPending = !progress.error && !progress.destination && form.hasConfirm &&
      /confirme primero la que esta pendiente/i.test(form.inlineError || "");
    const block = canFillOrigin(form, transaction) || progress.error ||
      (form.inlineError && !allowPending ? "ARCA devolvió un aviso. Revisá el resultado antes de reenviar: " + form.inlineError : "") ||
      (!assisted(transaction) ? "Este tipo de reparto no está habilitado en Cuenta Clara." : "");
    return { block, next: progress.destination };
  };
  async function showAccount({ review = false, confirmDiscard = false } = {}) {
    intent = await bridge("INTENT_GET");
    current = await readLedger();
    let note = lastResult, status = lastResult ? "success" : "", pending = null;
    if (intent) {
      const verification = verifyTransaction(
        intent.before,
        current.account,
        intent.transaction,
      );
      if (verification.ok) {
        await bridge("INTENT_CLEAR");
        intent = null;
        note = "La cuenta nueva coincide con el reparto del origen anterior.";
        if (verification.interestChange)
          note += " ARCA también recalculó los intereses: " +
            amount(Math.abs(verification.interestChange)) +
            (verification.interestChange < 0 ? " menos." : " más.");
        lastResult = note;
        status = "success";
      } else {
        const unchanged =
          intent.before.identity === current.account.identity &&
          !current.account.issues.length &&
          intent.before.fingerprint === current.account.fingerprint;
        pending = {
          confirmDiscard,
          message: unchanged
            ? "Este cálculo no muestra cambios respecto de la propuesta anterior. Puede estar desactualizado; eso no prueba que ARCA no haya recibido nada."
            : verification.reason,
        };
      }
    }
    plan = propose(current.account);
    isOpen = true;
    view.account(current.account, plan, { review: review && !pending, note, status, pending, assisted });
  }
  async function showForm(note = "") {
    undock();
    intent = await bridge("INTENT_GET");
    const form = await readForm();
    if (!intent || form.identity !== intent.before.identity)
      return view.error("No hay una propuesta vigente para este origen.");
    const transaction = intent.transaction;
    const { block, next } = formState(form, transaction);
    isOpen = true;
    if (submitted)
      return view.error("Ya se intentó enviar este paso. No lo repitas; verificá primero qué registró ARCA.");
    const ready = !block && !!next && destinationFieldsMatch(next);
    const kind = ready ? "add" : !block && !next && form.hasConfirm ? "confirm" : "";
    view.form(form, intent, { block, next, note, busy, ready, dock: kind });
    if (kind) {
      const slot = view.root.querySelector("[data-native-slot]");
      const control = nativeAction(kind);
      undock = dockAction(control, slot, {
        validate() {
          const fresh = readFormNow(form.identity);
          const state = formState(fresh, transaction);
          if (state.block) return state.block;
          if (nativeAction(kind) !== control) return "ARCA cambió el control de este paso.";
          if (kind === "confirm")
            return !state.next && fresh.hasConfirm ? "" : "El reparto pendiente cambió.";
          return JSON.stringify(state.next) === JSON.stringify(next) && destinationFieldsMatch(next)
            ? "" : "El destino mostrado cambió. No se agregó nada.";
        },
        onBlocked(reason) { void showForm(reason).catch(error => view.error(error.message)); },
        onSend() {
          submitted = true;
          slot.textContent = kind === "confirm" ? "Esperando confirmación de ARCA…" : "Esperando que ARCA agregue el destino…";
        },
      });
    }
  }
  async function act(action) {
    if (busy) return;
    if (action === "original") {
      restore();
      return;
    }
    if (action === "open" || action === "refresh") {
      if (context() === "form") await showForm();
      else await showAccount();
      return;
    }
    if (action === "prepare") {
      await showAccount({ review: true });
      return;
    }
    if (action === "back") {
      await showAccount();
      return;
    }
    if (action === "review-pending" || action === "cancel-discard") {
      await showAccount();
      return;
    }
    if (action === "ask-discard") {
      await showAccount({ confirmDiscard: true });
      return;
    }
    if (action === "discard-local") {
      if (context() !== "ledger") return;
      await bridge("INTENT_CLEAR");
      await showAccount();
      return;
    }
    if (action === "origin") {
      // An older account view can be restored from the browser's back cache.
      intent = await bridge("INTENT_GET");
      if (intent) {
        await showAccount();
        return;
      }
      busy = true;
      try {
        const selected = plan?.transactions.find(assisted);
        if (!selected)
          throw new Error("No hay un origen completo para revisar.");
        const fresh = await readLedger();
        if (
          fresh.account.fingerprint !== current.account.fingerprint ||
          fresh.account.identity !== current.account.identity
        )
          throw new Error("La cuenta cambió. Actualizá la propuesta.");
        intent = {
          before: {
            identity: current.account.identity,
            fingerprint: current.account.fingerprint,
            groups: current.account.groups.map((g) => ({
              id: g.id,
              balance: g.balance,
            })),
          },
          transaction: selected,
          calculationDate: current.account.calculationDate,
        };
        await bridge("INTENT_SET", intent);
        restore();
        openSource(fresh.sourceNodes, selected.source);
        return;
      } finally {
        busy = false;
      }
    }
    if (action === "stop") {
      await bridge("INTENT_CLEAR");
      intent = null;
      view.error(
        "Se descartó la asistencia. Los destinos que hayas agregado en ARCA siguen allí; revisalos en la pantalla original.",
      );
      return;
    }
    if (action === "check-form") {
      await showForm();
      return;
    }
    if (action === "fill") {
      busy = true;
      let fieldError = "";
      try {
        intent = await bridge("INTENT_GET");
        const form = await readForm();
        if (!intent || form.identity !== intent.before.identity)
          throw new Error("La propuesta ya no corresponde a esta sesión.");
        const { block, next } = formState(form, intent.transaction);
        if (submitted || block || !next)
          throw new Error(block || "No queda un destino listo para preparar.");
        undock();
        view.form(form, intent, { next, busy: true });
        await fillDestination(next, intent.calculationDate);
      } catch (error) {
        if (!(error instanceof DestinationFieldsError)) throw error;
        fieldError = error.message;
      } finally {
        busy = false;
      }
      if (fieldError) {
        await showForm(fieldError + " Pueden quedar campos a medio completar. No uses Agregar con estos campos; podés reintentar desde el panel.");
        return;
      }
      await showForm(
        "Datos cargados. Todavía no se envió nada.",
      );
    }
  }
  if (!demo)
    chrome.runtime.onMessage.addListener((message) => {
      if (message.type === "TOGGLE") {
        if (isOpen) dispatch("original");
        else dispatch("open");
      }
    });
  if (context() === "form" && intent) await showForm();
  else if (context() === "ledger" && intent) await showAccount();
  else view.launch();
  if (demo)
    globalThis.__CCMA_DEMO_VIEW__ = {
      open: () => act("open"),
      refresh: () => act("refresh"),
      showForm,
    };
}
