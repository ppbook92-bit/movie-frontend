// Branch: Local Storage & Vault State Management
import { CONFIG } from '../config.js';
import { saveToFirebase } from './firebase.js';

export function getLicenseKey() {
    let licenseKey = localStorage.getItem(CONFIG.LICENSE_STORAGE_KEY);
    if (!licenseKey) {
        licenseKey = "user_" + Math.random().toString(36).substring(2, 15);
        localStorage.setItem(CONFIG.LICENSE_STORAGE_KEY, licenseKey);
    }
    return licenseKey;
}

export function getDefaultState() {
    return {
        parts: [],
        currentPartIndex: 0,
        interactedWithCurrent: false,
        uncheckedPool: [],
        heldBackgroundPool: [],
        checkedMovies: [],
        watchlist: [],
        movieNotes: {},
        chatHistory: [],
        psychologicalMapText: "",
        vibeHistory: [],
        lastDropSlot: ""
    };
}

export function getVaultState() {
    try {
        const saved = JSON.parse(localStorage.getItem(CONFIG.VAULT_STORAGE_KEY));
        return saved ? { ...getDefaultState(), ...saved } : getDefaultState();
    } catch (e) {
        return getDefaultState();
    }
}

export function saveVaultStateLocally(state) {
    localStorage.setItem(CONFIG.VAULT_STORAGE_KEY, JSON.stringify(state));
}

export function saveVaultState(state, db, licenseKey) {
    saveVaultStateLocally(state);
    if (db && licenseKey) {
        saveToFirebase(db, licenseKey, state);
    }
}

export function saveMovieNote(title, noteText, db, licenseKey) {
    const state = getVaultState();
    state.movieNotes = state.movieNotes || {};
    const cleanNote = (noteText || "").trim();

    if (cleanNote) {
        state.movieNotes[title] = cleanNote;
        // Also mark as interacted so it feeds into the user's profile
        state.interactedWithCurrent = true;
    } else {
        delete state.movieNotes[title];
    }

    saveVaultState(state, db, licenseKey);
    return cleanNote;
}

export function toggleWatched(title, db, licenseKey) {
    const state = getVaultState();
    const exists = state.checkedMovies.includes(title);

    if (!exists) {
        state.checkedMovies.push(title);
        state.uncheckedPool = state.uncheckedPool.filter(m => m.title !== title);
        state.heldBackgroundPool = state.heldBackgroundPool.filter(m => m.title !== title);
        state.watchlist = (state.watchlist || []).filter(m => m.title !== title);
        state.interactedWithCurrent = true;
    } else {
        state.checkedMovies = state.checkedMovies.filter(t => t !== title);
    }

    saveVaultState(state, db, licenseKey);
    return !exists;
}

export function toggleWatchlist(item, db, licenseKey) {
    const state = getVaultState();
    state.watchlist = state.watchlist || [];
    const exists = state.watchlist.some(m => m.title === item.title);

    if (!exists) {
        state.watchlist.unshift({
            title: item.title,
            year: item.year || "N/A",
            desc: item.desc || "",
            is_movie: item.is_movie !== false
        });
        state.interactedWithCurrent = true;
    } else {
        state.watchlist = state.watchlist.filter(m => m.title !== item.title);
    }

    saveVaultState(state, db, licenseKey);
    return !exists;
}

export function syncCheck(checkbox, db, licenseKey) {
    const state = getVaultState();
    const title = checkbox.value;

    if (checkbox.checked) {
        if (!state.checkedMovies.includes(title)) {
            state.checkedMovies.push(title);
        }
        state.uncheckedPool = state.uncheckedPool.filter(m => m.title !== title);
        state.heldBackgroundPool = state.heldBackgroundPool.filter(m => m.title !== title);
        state.interactedWithCurrent = true;
    } else {
        state.checkedMovies = state.checkedMovies.filter(t => t !== title);
    }
    saveVaultState(state, db, licenseKey);
}
