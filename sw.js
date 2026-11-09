// This file is required to trigger the PWA Install prompt
self.addEventListener('install', (e) => {
    console.log('[Service Worker] Installed');
});
self.addEventListener('fetch', (e) => {});

// Listen for the daily background push from Block 6
self.addEventListener('push', function(event) {
    let options = {
        body: event.data ? event.data.text() : 'Your new daily drop is ready!',
        icon: 'https://cdn-icons-png.flaticon.com/512/3172/3172554.png', 
        badge: 'https://cdn-icons-png.flaticon.com/512/3172/3172554.png',
        vibrate: [200, 100, 200]
    };

    event.waitUntil(
        self.registration.showNotification('WatchWorthy', options)
    );
});

// When they tap the notification, open the app directly
self.addEventListener('notificationclick', function(event) {
    event.notification.close();
    event.waitUntil(
        clients.openWindow('/') 
    );
});
