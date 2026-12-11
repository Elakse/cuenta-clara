const allowed = (url) => {
  try {
    const u = new URL(url);
    return (
      u.origin === "https://servicios2.afip.gob.ar" &&
      u.pathname.startsWith("/tramites_con_clave_fiscal/ccam/")
    );
  } catch {
    return false;
  }
};
chrome.action.onClicked.addListener((tab) => {
  if (tab.id)
    chrome.tabs.sendMessage(tab.id, { type: "TOGGLE" }).catch(() => {});
});
chrome.tabs.onRemoved.addListener((id) =>
  chrome.storage.session.remove(`intent:${id}`),
);
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!sender.tab?.id || !allowed(sender.url)) return false;
  const key = `intent:${sender.tab.id}`;
  (async () => {
    if (message.type === "INTENT_GET") {
      const item = (await chrome.storage.session.get(key))[key];
      if (item && Date.now() - item.savedAt <= 15 * 60 * 1000)
        return item.value;
      await chrome.storage.session.remove(key);
      return null;
    }
    if (message.type === "INTENT_SET") {
      if (JSON.stringify(message.value).length > 120000)
        throw new Error("Propuesta demasiado grande");
      await chrome.storage.session.set({
        [key]: { savedAt: Date.now(), value: message.value },
      });
      return true;
    }
    if (message.type === "INTENT_CLEAR") {
      await chrome.storage.session.remove(key);
      return true;
    }
    return null;
  })()
    .then((value) => respond({ ok: true, value }))
    .catch(() => respond({ ok: false }));
  return true;
});
