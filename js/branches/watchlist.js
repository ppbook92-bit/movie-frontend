// Branch: Full-Screen My List (All / Plan to Watch / Watched)
import { getVaultState } from './storage.js';
import { getCatalogData } from './discover.js';

let activeMyListFilter = 'all'; // all | watchlist | watched

function escapeAttr(str) {
    return (str || "").replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function escapeHtml(str) {
    return (str || "")
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

export function updateWatchlistBadge() {
    const badge = document.getElementById('watchlistCount');
    if (!badge) return;
    const state = getVaultState();
    const count = (state.watchlist || []).length;
    badge.textContent = count;
    badge.style.display = count > 0 ? 'inline-flex' : 'none';
}

export function setMyListFilter(filter) {
    activeMyListFilter = filter;
    ['all', 'watchlist', 'watched'].forEach(f => {
        const btn = document.getElementById(`mylist-pill-${f}`);
        if (btn) btn.classList.toggle('active', f === filter);
    });
    renderWatchlistDrawer();
}

export function renderWatchlistDrawer() {
    const container = document.getElementById('watchlist-items');
    if (!container) return;

    const state = getVaultState();
    const watchlist = state.watchlist || [];
    const watchedTitles = state.checkedMovies || [];
    const catalog = getCatalogData();
    const catalogMap = new Map(catalog.map(m => [m.title.toLowerCase(), m]));

    const items = [];
    const seenKeys = new Set();

    if (activeMyListFilter === 'all' || activeMyListFilter === 'watchlist') {
        watchlist.forEach(item => {
            if (!item || !item.title) return;
            const key = item.title.toLowerCase();
            if (seenKeys.has(key)) return;
            seenKeys.add(key);
            const cat = catalogMap.get(key);
            items.push({
                title: item.title,
                year: item.year || (cat && cat.year) || '',
                poster: (cat && cat.poster) || item.poster || '',
                is_movie: cat ? cat.is_movie : Boolean(item.is_movie),
                status: 'watchlist',
                inCatalog: Boolean(cat)
            });
        });
    }

    if (activeMyListFilter === 'all' || activeMyListFilter === 'watched') {
        watchedTitles.forEach(title => {
            if (!title) return;
            const key = title.toLowerCase();
            if (seenKeys.has(key)) return;
            seenKeys.add(key);
            const cat = catalogMap.get(key);
            items.push({
                title,
                year: (cat && cat.year) || '',
                poster: (cat && cat.poster) || '',
                is_movie: cat ? cat.is_movie : false,
                status: 'watched',
                inCatalog: Boolean(cat)
            });
        });
    }

    if (items.length === 0) {
        const msg = activeMyListFilter === 'watched'
            ? "No watched titles yet.<br><br>Mark movies or anime as <b>✓ Seen</b> and ChilliPick will never recommend them again."
            : "Your list is empty.<br><br>Tap <b>+ My List</b> on any movie or anime to save it here.";
        container.innerHTML = `<div class="watchlist-empty">${msg}</div>`;
        return;
    }

    container.innerHTML = `<div class="poster-grid-2col">` + items.map(m => {
        const safeTitle = escapeAttr(m.title);
        const typeLabel = m.is_movie ? "MOVIE" : "ANIME";
        const clickAction = m.inCatalog ? `showSimilarTo('${safeTitle}')` : `askAIFromDiscover('Tell me more like ${safeTitle}')`;
        const posterHtml = m.poster
            ? `<img src="${escapeAttr(m.poster)}" alt="${safeTitle}" loading="lazy" decoding="async">`
            : `<div class="poster-fallback" style="width:100%;height:100%;border-radius:0;">🎬</div>`;

        return `
            <div class="grid-poster-card" onclick="${clickAction}">
                <div class="poster-frame">
                    ${posterHtml}
                    <span class="poster-badge-tl ${m.is_movie ? 'movie-badge' : ''}">${typeLabel}</span>
                    ${m.status === 'watched' ? '<span class="poster-badge-seen">✓</span>' : ''}
                    ${m.year ? `<span class="poster-badge-bl">${escapeHtml(String(m.year))}</span>` : ''}
                </div>
                <div class="grid-poster-title">${escapeHtml(m.title)}</div>
            </div>
        `;
    }).join('') + `</div>`;
}

export function openWatchlistDrawer() {
    if (window.switchAppView) window.switchAppView('mylist');
}

export function closeWatchlistDrawer() {}

export function switchDrawerTab(tab) {
    setMyListFilter(tab === 'watched' ? 'watched' : 'watchlist');
}
