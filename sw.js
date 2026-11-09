// This file is required to trigger the PWA Install prompt
self.addEventListener('install', (e) => {
    console.log('[Service Worker] Installed');
});
self.addEventListener('fetch', (e) => {});
