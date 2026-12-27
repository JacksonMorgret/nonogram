// Runs only in the self-hosted copy: saves the game for offline play and picks up new versions.
function OFFLINE_COPY() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (!("serviceWorker" in navigator)) return;
  const opened = Date.now();
  // If a newer version took over while this page was loading, load again so every file matches. Once per version.
  const match = async () => {
    if (Date.now() - opened > 8000 || !document.getElementById("game").hidden) return;   // never interrupt a puzzle
    const now = (await (await fetch("version.txt")).text()).trim();
    if (!document.getElementById("game").hidden || now === window.BUILD || sessionStorage.getItem("reloaded-for") === now) return;
    sessionStorage.setItem("reloaded-for", now);
    location.reload();
  };
  navigator.serviceWorker.addEventListener("controllerchange", () => match().catch(() => {}));
  match().catch(() => {});
  navigator.serviceWorker.register("sw.js").then(reg => {
    // An update that finished downloading last time takes over now. Otherwise look for one; that fails quietly offline.
    if (reg.waiting) reg.waiting.postMessage("update"); else reg.update().catch(() => {});
  }).catch(() => {});
}
