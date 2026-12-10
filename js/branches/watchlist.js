// Branch: My Watchlist Slide-Out Drawer
import { getVaultState } from './storage.js';
import { injectPosters } from './posters.js';

export function updateWatchlistBadge() {
    const state = getVaultState();
    const count = (state.watchlist || []).length;
    const badge = document.getElementById("watchlistCount");
    if (badge) {
        badge.textContent = count;
    }
}

export function renderWatchlistDrawer() {
    const container = document.getElementById("watchlist-items");
    if (!container) return;

    const state = getVaultState();
    const list = state.watchlist || [];

    if (list.length === 0) {
        container.innerHTML = `
            <div class="watchlist-empty">
                <div style="font-size: 28px; margin-bottom: 8px;">🍿</div>
                <div>Your watchlist is empty.</div>
                <div style="font-size: 12px; color: #8b949e; margin-top: 4px;">Tap <b>+ Save</b> on any pick to keep it here.</div>
            </div>`;
        return;
    }

    let html = "";
    list.forEach(item => {
        const rawTitle = item.title || "Unknown";
        const safeTitle = rawTitle.replace(/"/g, '&quot;');
        const safeJsTitle = rawTitle.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        const year = item.year || "N/A";
        const desc = item.desc || "";
        const isMovie = item.is_movie !== false;
        const isMovieStr = isMovie ? "true" : "false";
        const typeLabel = isMovie ? "Movie" : "Anime";
        const trailerUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(rawTitle + " " + year + " official trailer")}`;

        html += `
        <div class="movie-card-label" data-ismovie="${isMovieStr}" data-title="${safeTitle}">
            <div class="poster-column">
                <div class="poster-container"></div>
            </div>
            <div class="movie-text-content">
                <div class="card-meta-row">
                    <span class="type-pill ${isMovie ? 'pill-movie' : 'pill-anime'}">${typeLabel}</span>
                    <span class="card-year">${year}</span>
                </div>
                <div class="card-title-line"><b>${rawTitle}</b></div>
                <div class="card-desc">${desc}</div>
                <div class="card-actions">
                    <button class="card-btn btn-watched" onclick="markWatchlistWatched('${safeJsTitle}')">✓ Watched</button>
                    <a class="card-btn btn-trailer" href="${trailerUrl}" target="_blank" rel="noopener">▶ Trailer</a>
                    <button class="card-btn btn-remove" onclick="removeFromWatchlist('${safeJsTitle}')">✕</button>
                </div>
            </div>
        </div>`;
    });

    container.innerHTML = html;
    setTimeout(injectPosters, 40);
}

export function openWatchlistDrawer() {
    renderWatchlistDrawer();
    const overlay = document.getElementById("watchlist-overlay");
    const drawer = document.getElementById("watchlist-drawer");
    if (overlay) overlay.classList.add("open");
    if (drawer) drawer.classList.add("open");
}

export function closeWatchlistDrawer() {
    const overlay = document.getElementById("watchlist-overlay");
    const drawer = document.getElementById("watchlist-drawer");
    if (overlay) overlay.classList.remove("open");
    if (drawer) drawer.classList.remove("open");
}
