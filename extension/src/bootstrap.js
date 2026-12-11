(() => {
  if (globalThis.__cuentaClaraLoaded) return;
  globalThis.__cuentaClaraLoaded = true;
  import(chrome.runtime.getURL("src/main.js"))
    .then(({ start }) => start())
    .catch(() => {
      globalThis.__cuentaClaraLoaded = false;
      console.warn("Cuenta clara no pudo iniciar. ARCA sigue disponible.");
    });
})();
