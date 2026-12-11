// Dock the actual ARCA control without moving it, replacing it, or clicking it.
export function dockAction(control, slot, { validate, onBlocked, onSend }) {
  const originalStyle = control.getAttribute("style");
  const viewport = window.visualViewport;
  const scrollHost = slot.closest(".assistant-body");
  let sent = false, disposed = false;
  const reset = () => {
    if (originalStyle === null) control.removeAttribute("style");
    else control.setAttribute("style", originalStyle);
  };
  const set = (k, v) => control.style.setProperty(k, v, "important");
  const align = () => {
    if (disposed) return;
    const r = slot.getBoundingClientRect(), pane = scrollHost.getBoundingClientRect();
    const visible = !sent && slot.isConnected && control.isConnected &&
      r.width > 0 && r.height > 0 && r.top >= Math.max(0, pane.top) - 1 &&
      r.bottom <= Math.min(window.innerHeight, pane.bottom) + 1;
    set("visibility", visible ? "visible" : "hidden");
    for (const [key, value] of Object.entries({
      position: "fixed", top: r.top + "px", left: r.left + "px",
      width: r.width + "px", height: r.height + "px",
      "z-index": "2147483646", margin: "0", "box-sizing": "border-box",
      background: "#d2f8b6", color: "#14221a", border: "1px solid #d2f8b6",
      "border-radius": "10px", font: "700 14px system-ui", cursor: "pointer",
    })) set(key, value);
  };
  const gate = (event) => {
    let reason = "";
    if (sent) reason = "Ya se intentó este envío. Verificá el resultado antes de volver a intentar.";
    else if (!event.isTrusted) reason = "Usá el botón del panel para continuar.";
    else if (!slot.isConnected || control.matches(":disabled")) reason = "El formulario cambió. No se envió nada.";
    else {
      try { reason = validate(); }
      catch { reason = "No pude verificar el formulario. No se envió nada."; }
    }
    if (reason) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!sent && event.isTrusted) onBlocked(reason);
      return;
    }
    sent = true;
    onSend();
    // Leave the original handler/default action intact.
    requestAnimationFrame(align);
  };
  control.addEventListener("click", gate, true);
  const resize = new ResizeObserver(align);
  resize.observe(slot);
  scrollHost.addEventListener("scroll", align, { passive: true });
  window.addEventListener("resize", align);
  viewport?.addEventListener("resize", align);
  viewport?.addEventListener("scroll", align);
  align();
  return () => {
    disposed = true;
    resize.disconnect();
    scrollHost.removeEventListener("scroll", align);
    window.removeEventListener("resize", align);
    viewport?.removeEventListener("resize", align);
    viewport?.removeEventListener("scroll", align);
    control.removeEventListener("click", gate, true);
    reset();
  };
}
