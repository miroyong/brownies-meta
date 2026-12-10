// Meta dos Brownies — service worker (v13, Fases 5+6)
// HTML: rede primeiro, cache só como rede de segurança offline (nunca serve versão velha).
// Assets versionados (?v=N): cache primeiro com revalidação em segundo plano.
// SDK do Supabase: pré-cacheado para o app abrir offline; API do Supabase: nunca cacheada.
const VERSAO = "v13";
const CACHE = `brownies-meta-${VERSAO}`;
const SDK_URL = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
const SHELL = ["./", "./index.html", "./style.css?v=15", "./app.js?v=13",
  "./favicon.svg", "./manifest.webmanifest"];
const TIMEOUT_REDE = 4000;
const ehHtml = req =>
  req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html");

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL))
      .then(() => caches.open(CACHE))
      // SDK é opcional no install: falha de CDN não impede o SW de ativar.
      .then(c => c.add(new Request(SDK_URL, { mode: "cors" })).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", e => {
  if (e.data === "SKIP_WAITING") self.skipWaiting();
});

// Rede com prazo: se o Pages estiver lento, cai no cache em vez de travar a tela.
function comPrazo(p, ms) {
  return new Promise((ok, falha) => {
    const t = setTimeout(() => falha(new Error("timeout")), ms);
    p.then(v => { clearTimeout(t); ok(v); }, er => { clearTimeout(t); falha(er); });
  });
}

function guardar(req, res) {
  if (res && res.ok) {
    const copia = res.clone();
    caches.open(CACHE).then(c => c.put(req, copia)).catch(() => {});
  }
  return res;
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // SDK do Supabase (cross-origin): cache primeiro, rede como preenchimento.
  if (url.href === SDK_URL) {
    e.respondWith(
      caches.match(SDK_URL).then(cacheado => cacheado || fetch(req).then(r => guardar(req, r)))
    );
    return;
  }

  // API do Supabase e outros terceiros: sempre rede.
  if (url.origin !== location.origin) return;

  // index.html: rede primeiro; o cache só entra se a rede falhar (offline).
  // "no-cache" força revalidar: evita o cache de ~10 min do GitHub Pages.
  if (ehHtml(req)) {
    e.respondWith(
      comPrazo(fetch(new Request(req, { cache: "no-cache" })), TIMEOUT_REDE)
        .then(res => guardar("./index.html", res))
        .catch(async () => {
          const cacheado = await caches.match("./", { ignoreSearch: true })
            .then(r => r || caches.match("./index.html", { ignoreSearch: true }));
          return cacheado || new Response(
            "<!doctype html><meta charset=utf-8><title>Offline</title>" +
            "<p>Sem conexão e sem cópia local. Abra uma vez com internet.",
            { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
          );
        })
    );
    return;
  }

  // CSS/JS/imagens versionados: entrega do cache e revalida em segundo plano.
  const rede = fetch(req).then(r => guardar(req, r)).catch(() => null);
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(cacheado => cacheado || rede)
  );
});
