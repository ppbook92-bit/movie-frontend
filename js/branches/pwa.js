// Branch: PWA (Service Worker, Install Prompt & Push Notifications)
import { CONFIG } from '../config.js';
import { saveSubscriptionToFirestore } from './firebase.js';

export function initServiceWorker() {
    if ('serviceWorker' in navigator) { 
        navigator.serviceWorker.register('sw.js?v=7.5').then(reg => { 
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
    if ('Notification' in window && Notification.permission !== 'granted') {
        notifyBtn.style.display = 'block';
        notifyBtn.textContent = 'Daily Tips';
    } else {
        notifyBtn.style.display = 'none';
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
        new Notification(title, { 
            body: bodyText,
            icon: "icons/icon-192.png",
            badge: "icons/badge-96.png"
        });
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

        // Enforce smooth key rotation: if subscription belongs to old key, renew with current VAPID key
        const currentVapidVersion = "vapid_v75_" + CONFIG.PUBLIC_VAPID_KEY.slice(0, 10);
        const lastSyncedVapid = localStorage.getItem("chillipick_vapid_synced");

        if (!sub || lastSyncedVapid !== currentVapidVersion) {
            if (sub) {
                try { await sub.unsubscribe(); } catch(e) {}
            }
            sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(CONFIG.PUBLIC_VAPID_KEY)
            });
            localStorage.setItem("chillipick_vapid_synced", currentVapidVersion);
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

export async function requestPush(licenseKey, addMessage, notifyBtn, db) {
    if (!('Notification' in window)) {
        addMessage("❌ Your browser does not support notifications.", "ai");
        return;
    }

    if (Notification.permission === 'granted') {
        if (notifyBtn) notifyBtn.style.display = 'none';
        await autoSyncSubscription(licenseKey, db);
        return;
    }

    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
        if (notifyBtn) notifyBtn.style.display = 'none';
        addMessage("✅ Daily Recommendations enabled!", "ai");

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
            localStorage.setItem("chillipick_vapid_synced", "vapid_v75_" + CONFIG.PUBLIC_VAPID_KEY.slice(0, 10));
        } catch (err) {
            console.log("Push sub registration error:", err);
        }
    } else {
        addMessage("❌ Notifications blocked. Please allow them in your browser settings.", "ai");
    }
}
