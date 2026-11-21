// Branch: Firebase Cloud Database Sync (Ultra-Lean Architecture)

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
            
            // Merge cloud profile (taste map, watched list) without overwriting local cards
            const merged = {
                ...getDefaultState(),
                ...localData,
                psychologicalMapText: cloudData.psychologicalMapText || localData.psychologicalMapText || "",
                checkedMovies: Array.from(new Set([...(localData.checkedMovies || []), ...(cloudData.checkedMovies || [])])),
                vibeHistory: Array.from(new Set([...(localData.vibeHistory || []), ...(cloudData.vibeHistory || [])]))
            };
            saveVaultLocally(merged);
        }
    } catch (e) {
        console.log("Cloud boot check skipped:", e);
    }
}

export function saveToFirebase(db, licenseKey, state) {
    if (!db) return;
    try {
        // ULTRA-LEAN STORAGE: Only sync the psychological map, vibes, and checked movies to the cloud.
        // Big movie lists stay strictly in phone localStorage to guarantee zero costs for 10,000+ users!
        const leanCloudData = {
            psychologicalMapText: state.psychologicalMapText || "",
            checkedMovies: state.checkedMovies || [],
            vibeHistory: state.vibeHistory || [],
            updatedAt: Date.now()
        };
        db.collection("users").doc(licenseKey).set(leanCloudData, { merge: true })
            .catch(err => console.log("Firebase sync quiet err:", err));
    } catch (e) {
        console.log("Firebase save skipped:", e);
    }
}

export async function saveSubscriptionToFirestore(db, licenseKey, sub) {
    if (!db) return;
    try {
        // Microscopic push subscription string (~0.3 KB)
        await db.collection("subscriptions").doc(licenseKey).set({
            subscription: JSON.stringify(sub),
            updatedAt: Date.now()
        }, { merge: true });
    } catch (e) {
        console.log("Firebase sub save quiet err:", e);
    }
}
