// Branch: PWA (Service Worker, Install Prompt & Push Notifications)
import { CONFIG } from '../config.js';
import { saveSubscriptionToFirestore } from './firebase.js';

export function initServiceWorker() {
    if ('serviceWorker' in navigator) { 
        navigator.serviceWorker.register('sw.js?v=7.4').then(reg => { 
            reg.update(); 
        }).catch(err => console.log('SW fail:', err));
    }
}

export function setupInstallPrompt(installBtn) {
    if (!installBtn) return;
    let deferredPrompt = null;
    
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault(); 
        deferredPrompt = e; 
        installBtn.style.display = 'block';
    });

    installBtn.addEventListener('click', async () => {
        if (deferredPrompt) {
            deferredPrompt.prompt();
            const { outcome } = await deferredPrompt.userChoice;
            if (outcome === 'accepted') installBtn.style.display = 'none';
            deferredPrompt = null;
        }
    });
}

export function setupNotifyButton(notifyBtn) {
    if (!notifyBtn) return;
    if ('Notification' in window) {
        notifyBtn.style.display = 'block';
        if (Notification.permission === 'granted') {
            notifyBtn.textContent = '🔔 Test Push';
        } else {
            notifyBtn.textContent = 'Daily Tips';
        }
    }
}

export function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/\-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) {
        outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
}

export async function triggerPhoneNotification(title, bodyText) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try {
        if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.ready;
            if (reg && reg.showNotification) {
                await reg.showNotification(title, {
                    body: bodyText,
                    icon: "icons/icon-192.png",
                    badge: "icons/badge-96.png",
                    vibrate: [200, 100, 200]
                });
                return;
            }
        }
        new Notification(title, { body: bodyText });
    } catch (e) {
        console.log("Notification err:", e);
    }
}

export async function autoSyncSubscription(licenseKey, db) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    if (!('serviceWorker' in navigator)) return;

    try {
        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();

        // If no subscription yet, or to guarantee registration with current VAPID key
        if (!sub) {
            sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(CONFIG.PUBLIC_VAPID_KEY)
            });
        }

        if (sub) {
            // 1. Sync to Render Backend
            fetch(CONFIG.SUBSCRIBE_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ license_key: licenseKey, subscription: sub })
            }).catch(e => console.log("[AutoSync] Backend sync error:", e));

            // 2. Sync to Firebase Firestore Cloud Database
            if (db) {
                saveSubscriptionToFirestore(db, licenseKey, sub);
            }
            console.log("[AutoSync] Push subscription registered successfully.");
        }
    } catch (err) {
        console.log("[AutoSync] Push auto-registration error:", err);
    }
}

export async function triggerTestPush(addMessage) {
    addMessage("🚀 Triggering test push from server... lock your phone or close app now!", "ai");
    try {
        const res = await fetch("https://movie-backend-api-993j.onrender.com/api/test-push");
        const data = await res.json();
        console.log("[TestPush] Result:", data);
    } catch (e) {
        console.log("[TestPush] Error:", e);
    }
}

export async function requestPush(licenseKey, addMessage, notifyBtn, db) {
    if (!('Notification' in window)) {
        addMessage("❌ Your browser does not support notifications.", "ai");
        return;
    }

    if (Notification.permission === 'granted') {
        // If already granted, tapping the button triggers a real test push from server!
        await autoSyncSubscription(licenseKey, db);
        await triggerTestPush(addMessage);
        return;
    }

    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
        if (notifyBtn) {
            notifyBtn.textContent = '🔔 Test Push';
        }
        addMessage("✅ Daily Recommendations enabled! Subscribing device...", "ai");

        try {
            const reg = await navigator.serviceWorker.ready;
            const existingSub = await reg.pushManager.getSubscription();
            if (existingSub) {
                try { await existingSub.unsubscribe(); } catch(e) {}
            }

            const sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(CONFIG.PUBLIC_VAPID_KEY)
            });

            // 1. Send to Backend
            await fetch(CONFIG.SUBSCRIBE_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ license_key: licenseKey, subscription: sub })
            });

            // 2. Save directly to Firebase Firestore
            if (db) {
                saveSubscriptionToFirestore(db, licenseKey, sub);
            }

            addMessage("🎉 Device registered with push server! Test push incoming in 3 seconds...", "ai");
            setTimeout(() => triggerTestPush(addMessage), 3000);
        } catch (err) {
            console.log("Push sub registration error:", err);
            addMessage("⚠️ Push subscription setup failed: " + err.message, "ai");
        }
    } else {
        addMessage("❌ Notifications blocked. Please allow them in your browser settings.", "ai");
    }
}
