// Branch: Firebase Cloud Database Sync

export function initFirebase(firebaseConfig) {
    let db = null;
    try {
        if (typeof firebase !== 'undefined' && firebase.initializeApp) {
            firebase.initializeApp(firebaseConfig);
            db = firebase.firestore();
        }
    } catch (e) {
        console.log("Firebase init fallback to local:", e);
    }
    return db;
}

export async function syncFromFirebaseOnBoot(db, licenseKey, getVaultState, getDefaultState, saveVaultLocally) {
    if (!db) return;
    try {
        const doc = await db.collection("users").doc(licenseKey).get();
        if (doc.exists) {
            const cloudData = doc.data();
            const localData = getVaultState();
            let cloudState = null;
            try { 
                cloudState = cloudData.vaultJson ? JSON.parse(cloudData.vaultJson) : null; 
            } catch (e) {}
            
            if (cloudState && (!localData.parts || localData.parts.length === 0) && cloudState.parts && cloudState.parts.length > 0) {
                saveVaultLocally({ ...getDefaultState(), ...cloudState });
            }
        }
    } catch (e) {
        console.log("Cloud boot check skipped:", e);
    }
}

export function saveToFirebase(db, licenseKey, state) {
    if (!db) return;
    try {
        db.collection("users").doc(licenseKey).set({
            vaultJson: JSON.stringify(state),
            updatedAt: Date.now()
        }, { merge: true }).catch(err => console.log("Firebase sync quiet err:", err));
    } catch (e) {
        console.log("Firebase save skipped:", e);
    }
}
