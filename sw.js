// Service worker : l'appli s'ouvre et fonctionne même sans connexion.
const VERSION = 'au-menu-v2';
const SHELL = ['./','index.html','styles.css','app.js','engine.js','data.js','monde.js','photos.js','sync.js','ai.js','config.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if(e.request.method !== 'GET') return;
  // Jamais de cache pour les données (Supabase) ni pour l'IA.
  if(/supabase\.co$/.test(u.hostname) || u.hostname === 'api.anthropic.com') return;
  if(u.origin === location.origin){
    // Fichiers de l'appli : réseau d'abord (pour recevoir les mises à jour), cache si hors ligne.
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return r })
      .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
    return;
  }
  // Bibliothèques, polices et photos des recettes : cache d'abord.
  if(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net|esm\.sh|themealdb\.com|wikimedia\.org/.test(u.hostname)){
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const c = res.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return res })));
  }
});
