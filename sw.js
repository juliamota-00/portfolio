// Deixa o painel abrir mesmo sem internet (mostra a última versão salva das páginas).
// Os dados continuam vindo do banco: sem internet, o painel avisa que não conseguiu salvar.
// IMPORTANTE: troque a versão (v2 → v3...) sempre que mudar arquivos do painel. Assim o navegador
// instala o service worker novo, baixa tudo de novo e apaga a cópia antiga.
const VERSAO = 'v2';
const CACHE = 'painel-' + VERSAO;
const BASE = [
  '/painel/', '/painel/supa.js', '/painel/demo.js', '/painel/looks.js', '/painel/curriculo.js',
  '/entrar/', '/painel/manifest.webmanifest', '/painel/icon-192.png'
];
// Bibliotecas de fora (sem elas o painel não abre). Guardadas se der; se o CDN falhar, a instalação segue.
const EXTERNOS = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'
];
const CDNS = ['https://cdn.jsdelivr.net', 'https://cdnjs.cloudflare.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all([
    c.addAll(BASE.map(u => new Request(u, { cache: 'reload' }))),
    ...EXTERNOS.map(u => fetch(u, { mode: 'cors' }).then(r => r.ok && c.put(u, r)).catch(() => {}))
  ])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  const doSite = u.origin === location.origin;
  if (e.request.method !== 'GET' || (!doSite && !CDNS.includes(u.origin)) || u.pathname.startsWith('/api/')) return;
  // Rede primeiro (sempre a versão mais nova); sem internet, usa a cópia guardada.
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok || (!doSite && r.type === 'opaque')) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.match(e.request).then(r => r || (doSite && e.request.mode === 'navigate' ? caches.match('/painel/') : r))));
});
