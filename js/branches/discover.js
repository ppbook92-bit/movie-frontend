// Branch: Local-First Discover (Poster Grid, Categories & "More Like This" — 0 API Tokens)
import { getVaultState } from './storage.js';
import { injectPosters } from './posters.js';

const CATEGORIES = [
    "All",
    "Retro Anime",
    "Mind-Bending Sci-Fi",
    "Cozy Anime",
    "90s Thrillers",
    "Dark Psychological",
    "Hidden Gems",
    "Emotional Drama"
];

let catalogData = [];
let activeCategory = "All";
let activeFormat = "all"; // all | movies | anime
let activeSimilarSeed = null;
let searchQuery = "";

export async function loadCatalog() {
    if (catalogData.length > 0) return catalogData;
    try {
        const res = await fetch('data/catalog.json?v=1');
        if (!res.ok) throw new Error("Catalog fetch failed");
        catalogData = await res.json();
    } catch (e) {
        console.log("Catalog load error:", e);
        catalogData = [];
    }
    return catalogData;
}

function escapeAttr(str) {
    return (str || "").replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function scoreSimilarity(seed, candidate) {
    if (!seed || !candidate || seed.title === candidate.title) return -1;
    let score = 0;

    // 1. Direct curated similar link
    const seedSim = (seed.similar || []).map(s => s.toLowerCase());
    if (seedSim.includes(candidate.title.toLowerCase())) score += 10;

    // 2. Shared tags
    const seedTags = new Set((seed.tags || []).map(t => t.toLowerCase()));
    (candidate.tags || []).forEach(t => {
        if (seedTags.has(t.toLowerCase())) score += 2;
    });

    // 3. Shared categories
    const seedCats = new Set(seed.categories || []);
    (candidate.categories || []).forEach(c => {
        if (seedCats.has(c)) score += 1;
    });

    return score;
}

function getFilteredItems() {
    let items = [...catalogData];

    if (activeFormat === "movies") {
        items = items.filter(m => m.is_movie === true);
    } else if (activeFormat === "anime") {
        items = items.filter(m => m.is_movie === false);
    }

    if (activeSimilarSeed) {
        return items
            .map(item => ({ item, score: scoreSimilarity(activeSimilarSeed, item) }))
            .filter(x => x.score > 0)
            .sort((a, b) => b.score - a.score)
            .map(x => x.item);
    }

    if (activeCategory !== "All") {
        items = items.filter(m => (m.categories || []).includes(activeCategory));
    }

    if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        // Check if query matches a title directly -> show it + its similar matches
        const exactMatch = catalogData.find(m => m.title.toLowerCase().includes(q));
        const directMatches = items.filter(m =>
            m.title.toLowerCase().includes(q) ||
            (m.desc || "").toLowerCase().includes(q) ||
            (m.tags || []).some(t => t.toLowerCase().includes(q)) ||
            (m.categories || []).some(c => c.toLowerCase().includes(q))
        );

        if (exactMatch && directMatches.length <= 3) {
            const related = items
                .map(item => ({ item, score: scoreSimilarity(exactMatch, item) }))
                .filter(x => x.score >= 3 && !directMatches.some(d => d.title === x.item.title))
                .sort((a, b) => b.score - a.score)
                .slice(0, 6)
                .map(x => x.item);
            return [...directMatches, ...related];
        }
        return directMatches;
    }

    return items;
}

export function renderCategoryPills() {
    const bar = document.getElementById('discover-categories');
    if (!bar) return;

    bar.innerHTML = CATEGORIES.map(cat => {
        const isActive = !activeSimilarSeed && activeCategory === cat;
        return `<button class="cat-pill ${isActive ? 'active' : ''}" onclick="setDiscoverCategory('${escapeAttr(cat)}')">${cat}</button>`;
    }).join('');
}

export function renderDiscoverGrid() {
    const grid = document.getElementById('discover-grid');
    const banner = document.getElementById('discover-similar-banner');
    if (!grid) return;

    if (banner) {
        if (activeSimilarSeed) {
            banner.style.display = 'flex';
            banner.innerHTML = `
                <span>✨ More like <b>${activeSimilarSeed.title}</b></span>
                <button class="clear-similar-btn" onclick="clearDiscoverSimilar()">✕ Show All</button>
            `;
        } else {
            banner.style.display = 'none';
            banner.innerHTML = '';
        }
    }

    const items = getFilteredItems();
    const state = getVaultState();
    const watchedSet = new Set((state.checkedMovies || []).map(t => t.toLowerCase()));
    const savedSet = new Set((state.watchlist || []).map(m => (m.title || "").toLowerCase()));

    if (items.length === 0) {
        const safeQ = escapeAttr(searchQuery.trim());
        grid.innerHTML = `
            <div class="discover-empty">
                <p>No local matches for <b>"${searchQuery.trim()}"</b> yet.</p>
                <button class="action-btn" onclick="askAIFromDiscover('More movies or anime like ${safeQ}')">
                    ✨ Ask ChilliPick AI for more like "${searchQuery.trim()}"
                </button>
            </div>
        `;
        return;
    }

    grid.innerHTML = items.map(m => {
        const isWatched = watchedSet.has(m.title.toLowerCase());
        const isSaved = savedSet.has(m.title.toLowerCase());
        const typeLabel = m.is_movie ? "Movie" : "Anime";
        const typeClass = m.is_movie ? "pill-movie" : "pill-anime";
        const safeTitle = escapeAttr(m.title);

        return `
            <div class="discover-card movie-card-label ${isWatched ? 'card-is-watched' : ''}"
                 data-title="${safeTitle}"
                 data-year="${escapeAttr(m.year)}"
                 data-desc="${escapeAttr(m.desc)}"
                 data-ismovie="${m.is_movie ? 'true' : 'false'}">
                <div class="discover-poster-wrap" onclick="showSimilarTo('${safeTitle}')" title="Tap for more like ${safeTitle}">
                    <div class="poster-container"></div>
                    <span class="type-pill ${typeClass} discover-pill">${typeLabel}</span>
                </div>
                <div class="movie-text-content discover-card-body">
                    <div class="discover-title" onclick="showSimilarTo('${safeTitle}')"><b>${m.title}</b> <span class="card-year">(${m.year})</span></div>
                    <div class="discover-desc">${m.desc}</div>
                    <div class="discover-actions">
                        <button type="button" class="card-btn btn-save ${isSaved ? 'active' : ''}" onclick="toggleSaveCard(this)">${isSaved ? '★ Saved' : '+ Save'}</button>
                        <button type="button" class="card-btn btn-watched ${isWatched ? 'active' : ''}" onclick="toggleWatchedCard(this)">${isWatched ? '✓ Watched' : '✓ Seen'}</button>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    setTimeout(injectPosters, 30);
}

export function setDiscoverCategory(cat) {
    activeCategory = cat;
    activeSimilarSeed = null;
    renderCategoryPills();
    renderDiscoverGrid();
}

export function setDiscoverFormat(format, btn) {
    activeFormat = format;
    document.querySelectorAll('.discover-fmt-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    renderDiscoverGrid();
}

export function handleDiscoverSearch(val) {
    searchQuery = val || "";
    activeSimilarSeed = null;
    renderCategoryPills();
    renderDiscoverGrid();
}

export function showSimilarTo(title) {
    const seed = catalogData.find(m => m.title.toLowerCase() === (title || "").toLowerCase());
    if (!seed) return;
    activeSimilarSeed = seed;
    renderCategoryPills();
    renderDiscoverGrid();
    const discoverView = document.getElementById('discover-view');
    if (discoverView) discoverView.scrollTo({ top: 0, behavior: 'smooth' });
}

export function clearDiscoverSimilar() {
    activeSimilarSeed = null;
    renderCategoryPills();
    renderDiscoverGrid();
}

export async function initDiscover() {
    await loadCatalog();
    renderCategoryPills();
    renderDiscoverGrid();
}
