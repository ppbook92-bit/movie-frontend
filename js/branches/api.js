// Branch: Backend API Communication (Chat & Vault Refill)
import { CONFIG } from '../config.js';

export async function sendChatMessage({
    text,
    state,
    licenseKey,
    excludeList
}) {
    const res = await fetch(CONFIG.BACKEND_URL, {
        method: "POST", 
        headers: { "Content-Type": "application/json" }, 
        body: JSON.stringify({
            license_key: licenseKey,
            user_input: text,
            psychological_map: state.psychologicalMapText || "",
            checked_movies: state.checkedMovies || [],
            vibe_history: state.vibeHistory || [],
            exclude_titles: excludeList || []
        })
    });
    return await res.json();
}

export async function requestVaultRefill({
    state,
    licenseKey,
    excludeList
}) {
    const res = await fetch(CONFIG.BACKEND_URL, {
        method: "POST", 
        headers: { "Content-Type": "application/json" }, 
        body: JSON.stringify({
            license_key: licenseKey,
            user_input: "[REFILL_VAULT]",
            psychological_map: state.psychologicalMapText || "",
            checked_movies: state.checkedMovies || [],
            vibe_history: state.vibeHistory || [],
            exclude_titles: excludeList || []
        })
    });
    return await res.json();
}
