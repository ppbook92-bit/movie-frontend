// Branch: PWA (Service Worker, Install Prompt & Push Notifications)
import { CONFIG } from '../config.js';

export function initServiceWorker() {
    if ('serviceWorker' in navigator) { 
        navigator.serviceWorker.register('sw.js?v=7.2').then(reg => { 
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
                    icon: "icon-192.png",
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

export async function requestPush(licenseKey, addMessage, notifyBtn) {
    if (!('Notification' in window)) {
        addMessage("❌ Your browser does not support notifications.", "ai");
        return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
        if (notifyBtn) notifyBtn.style.display = 'none';
        await triggerPhoneNotification("Recommendations Ready", "Got some new picks for you!");
        addMessage("✅ Daily Recommendations enabled!", "ai");

        try {
            const reg = await navigator.serviceWorker.ready;
            // Unsubscribe any stale key to allow smooth VAPID key rotation
            const existingSub = await reg.pushManager.getSubscription();
            if (existingSub) {
                try { await existingSub.unsubscribe(); } catch(e) {}
            }

            const sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(CONFIG.PUBLIC_VAPID_KEY)
            });
            await fetch(CONFIG.SUBSCRIBE_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ license_key: licenseKey, subscription: sub })
            });
        } catch (err) {
            console.log("Push sub registration error:", err);
        }
    } else {
        addMessage("❌ Notifications blocked. Please allow them in your browser settings.", "ai");
    }
}
