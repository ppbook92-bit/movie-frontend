// ==========================================
// THE TRUNK: main.js
// Connects and coordinates all feature branches
// ==========================================

import { CONFIG } from './config.js';
import { initFirebase, syncFromFirebaseOnBoot } from './branches/firebase.js';
import { 
    getLicenseKey, 
    getDefaultState, 
    getVaultState, 
    saveVaultStateLocally, 
    saveVaultState, 
    saveMovieNote,
    syncCheck,
    toggleWatched,
    toggleWatchlist
} from './branches/storage.js';
import { 
    deduplicateMovies, 
    shuffleArray, 
    chunkIntoParts, 
    recordPartShown 
} from './branches/movies.js';
import { injectPosters } from './branches/posters.js';
import { 
    initServiceWorker, 
    setupInstallPrompt, 
    setupNotifyButton, 
    triggerPhoneNotification, 
    requestPush,
    autoSyncSubscription,
    syncPendingNotifSaves
} from './branches/pwa.js';
import { 
    addMessage, 
    showTyping, 
    removeTyping, 
    renderPartHTML 
} from './branches/ui.js';
import { sendChatMessage, requestVaultRefill } from './branches/api.js';
import { initScheduler, getCurrentSlotTag } from './branches/scheduler.js';
import {
    updateWatchlistBadge,
    renderWatchlistDrawer,
    openWatchlistDrawer,
    closeWatchlistDrawer,
    switchDrawerTab,
    setMyListFilter
} from './branches/watchlist.js';
import {
    initDiscover,
    getCatalogData,
    renderHeroCarousel,
    renderHomeShelves,
    goToHeroSlide,
    openSeeAll,
    closeSeeAll,
    loadMoreSeeAll,
    handleDiscoverSearch,
    commitRecentSearch,
    clearRecentSearches,
    useRecentSearch,
    clearSearchInput,
    pickRandomTitle,
    openFilterModal,
    closeFilterModal,
    toggleFilterFormat,
    toggleFilterSort,
    toggleFilterGenre,
    resetFilters,
    applyFilters,
    showSimilarTo,
    clearDiscoverSimilar,
    loadMoreDiscover
} from './branches/discover.js';

// 1. Initialize Core State & Services
const licenseKey = getLicenseKey();
const db = initFirebase(CONFIG.FIREBASE);
let activeMediaMode = 'all';

// 2. DOM Elements
const chatContainer = document.getElementById("chat-container");
const inputElement = document.getElementById("userInput");
const installBtn = document.getElementById('installBtn');
const notifyBtn = document.getElementById('notifyBtn');

// 3. Bottom Navigation View Switcher (home | search | ai | mylist)
export function switchAppView(view) {
    const normalized = view === 'discover' ? 'home' : view;
    const views = ['home', 'search', 'ai', 'mylist'];

    views.forEach(v => {
        const el = document.getElementById(`${v}-view`);
        const nav = document.getElementById(`nav-${v}`);
        if (el) el.classList.toggle('active', v === normalized);
        if (nav) nav.classList.toggle('active', v === normalized);
    });

    if (normalized === 'ai') {
        setTimeout(injectPosters, 50);
    } else if (normalized === 'mylist') {
        renderWatchlistDrawer();
    } else if (normalized === 'search') {
        const input = document.getElementById('discoverSearch');
        if (input && !input.value) setTimeout(() => input.focus(), 120);
    }
}

export function askAIFromDiscover(promptText) {
    switchAppView('ai');
    if (inputElement) {
        inputElement.value = promptText;
        send();
    }
}

export function saveMovieExperience(title) {
    const input = document.getElementById('movieExperienceInput');
    const status = document.getElementById('experienceStatus');
    if (!input) return;

    const saved = saveMovieNote(title, input.value, db, licenseKey);
    if (status) {
        status.textContent = saved
            ? '✓ Saved! Your psychological taste map will use this next time.'
            : 'Cleared note for this title.';
        status.classList.toggle('saved', Boolean(saved));
    }
}

export function quickToggleSave(title, btn) {
    const catalog = getCatalogData();
    const match = catalog.find(m => m.title.toLowerCase() === (title || "").toLowerCase());
    const item = match
        ? { title: match.title, year: match.year, desc: match.desc, is_movie: match.is_movie, poster: match.poster }
        : { title };
    const isNowSaved = toggleWatchlist(item, db, licenseKey);
    if (btn) {
        btn.classList.toggle('saved', isNowSaved);
        btn.textContent = isNowSaved ? '✓ My List' : '+ My List';
    }
    updateWatchlistBadge();
    renderWatchlistDrawer();
}

// 4. User Actions / Coordinators
export function setMediaMode(mode, btn) {
    activeMediaMode = mode;
    document.querySelectorAll('#vibe-chips .mode-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
}

export function pickVibe(vibeText) {
    if (!inputElement) return;
    inputElement.value = vibeText;
    send();
}

export async function send() {
    const rawText = inputElement ? inputElement.value.trim() : "";
    if (!rawText) return;

    const modeSuffix = activeMediaMode === 'movies'
        ? " (Live-action movies/shows ONLY, no anime)"
        : activeMediaMode === 'anime'
            ? " (Anime ONLY, no live-action)"
            : "";
    const text = rawText + modeSuffix;

    const state = getVaultState();

    const remainingPartsMovies = (state.parts || []).slice((state.currentPartIndex || 0) + 1).flat();
    const checkedLower = new Set((state.checkedMovies || []).map(t => t.toLowerCase()));
    const toHold = [...state.uncheckedPool, ...remainingPartsMovies].filter(
        m => m && m.title && !checkedLower.has(m.title.toLowerCase())
    );
    state.heldBackgroundPool = deduplicateMovies([...state.heldBackgroundPool, ...toHold], checkedLower);
    state.uncheckedPool = [];

    if (!state.vibeHistory.includes(rawText)) {
        state.vibeHistory.push(rawText);
    }
    saveVaultState(state, db, licenseKey);

    const modeBadge = activeMediaMode === 'movies' ? " [Movies Only]" : activeMediaMode === 'anime' ? " [Anime Only]" : "";
    addMessage(rawText + modeBadge, "user", chatContainer);
    if (inputElement) inputElement.value = "";

    const typingId = showTyping("Finding recommendations for you...", chatContainer);

    try {
        const excludeList = [
            ...(state.checkedMovies || []),
            ...state.heldBackgroundPool.map(m => m.title)
        ];

        const data = await sendChatMessage({
            text,
            state,
            licenseKey,
            excludeList
        });

        removeTyping(typingId);

        if (data.status === "success" && Array.isArray(data.batch) && data.batch.length >= 5) {
            const cleanBatch = deduplicateMovies(data.batch, checkedLower);
            state.parts = chunkIntoParts(cleanBatch, 5);
            state.currentPartIndex = 0;
            state.interactedWithCurrent = true;
            state.lastDropSlot = getCurrentSlotTag();
            if (data.psychological_map) {
                state.psychologicalMapText = data.psychological_map;
            }

            const firstPart = state.parts[0];
            recordPartShown(firstPart, state);

            state.chatHistory = state.chatHistory || [];
            state.chatHistory.push({ role: "user", text });
            state.chatHistory.push({
                role: "assistant",
                shown_titles: firstPart.map(m => m.title).filter(Boolean)
            });
            if (state.chatHistory.length > 10) {
                state.chatHistory = state.chatHistory.slice(-10);
            }

            saveVaultState(state, db, licenseKey);

            addMessage(renderPartHTML(firstPart, state, "Your Recommendations"), "ai", chatContainer);
            setTimeout(injectPosters, 50);
        } else {
            addMessage(`⚠️ ${data.message || "Could not load recommendations. Try again in a few seconds."}`, "ai", chatContainer);
        }
    } catch (e) {
        removeTyping(typingId);
        addMessage("Still finding your recommendations... syncing in a few seconds!", "ai", chatContainer);
        setTimeout(() => window.location.reload(), 8000);
    }
}

export function deliverPrevPart() {
    const state = getVaultState();
    if (!state.parts || state.currentPartIndex <= 0) return;

    state.currentPartIndex -= 1;
    const prevPart = state.parts[state.currentPartIndex];
    saveVaultState(state, db, licenseKey);

    const msg = addMessage(renderPartHTML(prevPart, state, "Previous Recommendations"), "ai", chatContainer);
    setTimeout(injectPosters, 50);
    if (msg) msg.scrollIntoView({ behavior: "smooth", block: "start" });
}

export async function deliverNextPart(headerLabel = "Your Recommendations") {
    const state = getVaultState();
    state.interactedWithCurrent = true;

    if (state.parts && state.currentPartIndex + 1 < state.parts.length) {
        state.currentPartIndex += 1;
        const nextPart = state.parts[state.currentPartIndex];
        recordPartShown(nextPart, state);
        saveVaultState(state, db, licenseKey);

        const msg = addMessage(renderPartHTML(nextPart, state, headerLabel), "ai", chatContainer);
        setTimeout(injectPosters, 50);
        if (msg) msg.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
    }

    const typingId = showTyping("Loading more recommendations...", chatContainer);

    try {
        const checkedLower = new Set((state.checkedMovies || []).map(t => t.toLowerCase()));
        const carryOverUnchecked = deduplicateMovies(
            [...state.uncheckedPool, ...state.heldBackgroundPool],
            checkedLower
        );

        const excludeList = [
            ...(state.checkedMovies || []),
            ...carryOverUnchecked.map(m => m.title)
        ];

        const data = await requestVaultRefill({
            state,
            licenseKey,
            excludeList
        });

        removeTyping(typingId);

        if (data.status === "success" && Array.isArray(data.batch) && data.batch.length >= 5) {
            if (data.psychological_map) {
                state.psychologicalMapText = data.psychological_map;
            }
            const combinedUnique = deduplicateMovies(
                [...carryOverUnchecked, ...data.batch],
                checkedLower
            );
            const shuffledPool = shuffleArray(combinedUnique);

            state.uncheckedPool = [];
            state.heldBackgroundPool = [];
            state.parts = chunkIntoParts(shuffledPool, 5);
            state.currentPartIndex = 0;
            state.lastDropSlot = getCurrentSlotTag();

            const firstPart = state.parts[0];
            recordPartShown(firstPart, state);
            saveVaultState(state, db, licenseKey);

            const msg = addMessage(renderPartHTML(firstPart, state, "More Recommendations"), "ai", chatContainer);
            setTimeout(injectPosters, 50);
            if (msg) msg.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
            addMessage(`⚠️ ${data.message || "Could not load more right now. Try again in a moment."}`, "ai", chatContainer);
        }
    } catch (e) {
        removeTyping(typingId);
        addMessage("Still loading more picks... syncing in a few seconds!", "ai", chatContainer);
        setTimeout(() => window.location.reload(), 8000);
    }
}

export function handleSyncCheck(checkbox) {
    syncCheck(checkbox, db, licenseKey);
}

export function handleToggleSaveCard(btn) {
    const card = btn.closest('.movie-card-label');
    if (!card) return;
    const item = {
        title: card.dataset.title,
        year: card.dataset.year,
        desc: card.dataset.desc,
        poster: card.dataset.poster || '',
        is_movie: card.dataset.ismovie === "true"
    };
    const isNowSaved = toggleWatchlist(item, db, licenseKey);
    btn.classList.toggle('active', isNowSaved);
    btn.classList.toggle('saved', isNowSaved);
    btn.textContent = isNowSaved ? '✓ My List' : '+ My List';
    updateWatchlistBadge();
    renderWatchlistDrawer();
    renderHeroCarousel();
}

export function handleToggleWatchedCard(btn) {
    const card = btn.closest('.movie-card-label');
    if (!card) return;
    const title = card.dataset.title;
    const isNowWatched = toggleWatched(title, db, licenseKey);
    btn.classList.toggle('active', isNowWatched);
    btn.classList.toggle('saved', isNowWatched);
    btn.textContent = isNowWatched ? '✓ Watched' : '✓ Seen';
    card.classList.toggle('card-is-watched', isNowWatched);

    if (isNowWatched) {
        const saveBtn = card.querySelector('.btn-save');
        if (saveBtn) {
            saveBtn.classList.remove('active', 'saved');
            saveBtn.textContent = '+ My List';
        }
    }
    updateWatchlistBadge();
    renderWatchlistDrawer();
    renderHomeShelves();
}

export function handleMarkWatchlistWatched(title) {
    toggleWatched(title, db, licenseKey);
    updateWatchlistBadge();
    renderWatchlistDrawer();
}

export function handleRemoveFromWatchlist(title) {
    toggleWatchlist({ title }, db, licenseKey);
    updateWatchlistBadge();
    renderWatchlistDrawer();
}

export function handleUndoWatched(title) {
    toggleWatched(title, db, licenseKey);
    renderWatchlistDrawer();
}

export function handleRequestPush() {
    requestPush(licenseKey, (text, sender) => addMessage(text, sender, chatContainer), notifyBtn, db);
}

function saveMovieFromNotification(movie) {
    const state = getVaultState();
    const alreadySaved = (state.watchlist || []).some(m => m.title === movie.title);
    if (!alreadySaved) {
        toggleWatchlist(movie, db, licenseKey);
        updateWatchlistBadge();
        renderWatchlistDrawer();
    }
}

function focusLatestRecommendations() {
    switchAppView('ai');
    if (!chatContainer) return;
    const aiMsgs = chatContainer.querySelectorAll('.msg-ai');
    const lastRec = aiMsgs[aiMsgs.length - 1];
    if (lastRec) lastRec.scrollIntoView({ behavior: "smooth", block: "start" });
}

// 5. Attach to Window for Full Backward Compatibility
window.switchAppView = switchAppView;
window.askAIFromDiscover = askAIFromDiscover;
window.saveMovieExperience = saveMovieExperience;
window.quickToggleSave = quickToggleSave;
window.goToHeroSlide = goToHeroSlide;
window.openSeeAll = openSeeAll;
window.closeSeeAll = closeSeeAll;
window.loadMoreSeeAll = loadMoreSeeAll;
window.handleDiscoverSearch = handleDiscoverSearch;
window.commitRecentSearch = commitRecentSearch;
window.clearRecentSearches = clearRecentSearches;
window.useRecentSearch = useRecentSearch;
window.clearSearchInput = clearSearchInput;
window.pickRandomTitle = pickRandomTitle;
window.openFilterModal = openFilterModal;
window.closeFilterModal = closeFilterModal;
window.toggleFilterFormat = toggleFilterFormat;
window.toggleFilterSort = toggleFilterSort;
window.toggleFilterGenre = toggleFilterGenre;
window.resetFilters = resetFilters;
window.applyFilters = applyFilters;
window.showSimilarTo = showSimilarTo;
window.clearDiscoverSimilar = clearDiscoverSimilar;
window.loadMoreDiscover = loadMoreDiscover;
window.setMediaMode = setMediaMode;
window.pickVibe = pickVibe;
window.send = send;
window.deliverPrevPart = deliverPrevPart;
window.deliverNextPart = deliverNextPart;
window.syncCheck = handleSyncCheck;
window.requestPush = handleRequestPush;
window.toggleSaveCard = handleToggleSaveCard;
window.toggleWatchedCard = handleToggleWatchedCard;
window.openWatchlist = openWatchlistDrawer;
window.closeWatchlist = closeWatchlistDrawer;
window.switchDrawerTab = switchDrawerTab;
window.setMyListFilter = setMyListFilter;
window.markWatchlistWatched = handleMarkWatchlistWatched;
window.removeFromWatchlist = handleRemoveFromWatchlist;
window.undoWatched = handleUndoWatched;

// 6. Bootstrap App on Load
window.addEventListener('load', async () => {
    initServiceWorker();
    setupInstallPrompt(installBtn);
    setupNotifyButton(notifyBtn);

    autoSyncSubscription(licenseKey, db);

    await syncFromFirebaseOnBoot(db, licenseKey, getVaultState, getDefaultState, saveVaultStateLocally);
    await syncPendingNotifSaves(saveMovieFromNotification, focusLatestRecommendations);
    updateWatchlistBadge();

    await initDiscover();
    renderWatchlistDrawer();

    const state = getVaultState();
    if (state.parts && state.parts.length > 0) {
        const currentPart = state.parts[state.currentPartIndex] || state.parts[0];
        addMessage(renderPartHTML(currentPart, state, "Your Recommendations"), "ai", chatContainer);
        setTimeout(() => {
            injectPosters();
            if (window.location.search.includes('view=recs')) {
                focusLatestRecommendations();
            }
        }, 50);
    }

    initScheduler({
        getVaultState,
        saveVaultState: (s) => saveVaultState(s, db, licenseKey),
        triggerPhoneNotification,
        deliverNextPart,
        renderPartHTML,
        addMessage: (t, s) => addMessage(t, s, chatContainer),
        injectPosters
    });
});
