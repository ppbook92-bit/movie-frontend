// Branch: Local-First Discover (Poster Grid, Categories, Hero Detail & Personal Experience Notes — 0 API Tokens)
import { getVaultState } from './storage.js';
import { injectPosters, registerCatalogPosters } from './posters.js';

const CATEGORIES = [
    "All",
    "Retro Anime",
    "Mind-Bending Sci-Fi",
    "Cozy Anime",
    "90s Thrillers",
    "Dark Psychological",
    "Hidden Gems",
    "Emotional Drama",
    "Action & Adventure",
    "Crime & Mystery",
    "Comedy & Feel-Good",
    "Fantasy",
    "Horror"
];

const PAGE_SIZE = 40;

let catalogData = [];
let activeCategory = "All";
let activeFormat = "all"; // all | movies | anime
let activeSimilarSeed = null;
let searchQuery = "";
let visibleLimit = PAGE_SIZE;

export async function loadCatalog() {
    if (catalogData.length > 0) return catalogData;
    try {
        const res = await fetch('data/catalog.json?v=3');
        if (!res.ok) throw new Error("Catalog fetch failed");
        catalogData = await res.json();
        registerCatalogPosters(catalogData);
    } catch (e) {
        console.log("Catalog load error:", e);
        catalogData = [];
    }
    return catalogData;
}

function escapeAttr(str) {
    return (str || "").replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function escapeHtml(str) {
    return (str || "")
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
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
        if (seedCats.has(c)) score += 2;
    });

    // 4. Same format bonus
    if (Boolean(seed.is_movie) === Boolean(candidate.is_movie)) {
        score += 1;
    }

    return score;
}

function getSimilarItems(seed) {
    return catalogData
        .map(item => ({ item, score: scoreSimilarity(seed, item) }))
        .filter(x => x.score > 1)
        .sort((a, b) => b.score - a.score)
        .slice(0, 12)
        .map(x => x.item);
}

function getFilteredItems() {
    let items = [...catalogData];

    if (activeFormat === "movies") {
        items = items.filter(m => m.is_movie === true);
    } else if (activeFormat === "anime") {
        items = items.filter(m => m.is_movie === false);
    }

    if (activeCategory !== "All") {
        items = items.filter(m => (m.categories || []).includes(activeCategory));
    }

    if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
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
        const isActive = activeCategory === cat;
        return `<button class="cat-pill ${isActive ? 'active' : ''}" onclick="setDiscoverCategory('${escapeAttr(cat)}')">${cat}</button>`;
    }).join('');
}

function renderDetailView(seed) {
    const browseWrap = document.getElementById('discover-browse-wrap');
    const detailEl = document.getElementById('discover-detail');
    if (!detailEl) return;

    if (browseWrap) browseWrap.style.display = 'none';
    detailEl.style.display = 'flex';

    const state = getVaultState();
    const watchedSet = new Set((state.checkedMovies || []).map(t => t.toLowerCase()));
    const savedSet = new Set((state.watchlist || []).map(m => (m.title || "").toLowerCase()));
    const existingNote = (state.movieNotes && state.movieNotes[seed.title]) || "";

    const isWatched = watchedSet.has(seed.title.toLowerCase());
    const isSaved = savedSet.has(seed.title.toLowerCase());
    const typeLabel = seed.is_movie ? "Movie" : "Anime";
    const typeClass = seed.is_movie ? "pill-movie" : "pill-anime";
    const safeTitle = escapeAttr(seed.title);
    const trailerUrl = seed.trailer_id
        ? `https://www.youtube.com/watch?v=${encodeURIComponent(seed.trailer_id)}`
        : `https://www.youtube.com/results?search_query=${encodeURIComponent(seed.title + " " + (seed.year || "") + " official trailer")}`;
    const tagsHtml = (seed.categories || []).map(c => `<span class="detail-tag">${c}</span>`).join('');

    const similarList = getSimilarItems(seed);

    const similarRowsHtml = similarList.map(m => {
        const mWatched = watchedSet.has(m.title.toLowerCase());
        const mSaved = savedSet.has(m.title.toLowerCase());
        const mType = m.is_movie ? "Movie" : "Anime";
        const mClass = m.is_movie ? "pill-movie" : "pill-anime";
        const mSafe = escapeAttr(m.title);

        return `
            <div class="similar-row movie-card-label ${mWatched ? 'card-is-watched' : ''}"
                 data-title="${mSafe}"
                 data-year="${escapeAttr(m.year)}"
                 data-desc="${escapeAttr(m.desc)}"
                 data-poster="${escapeAttr(m.poster || '')}"
                 data-ismovie="${m.is_movie ? 'true' : 'false'}">
                <div class="similar-thumb" onclick="showSimilarTo('${mSafe}')">
                    <div class="poster-container"></div>
                </div>
                <div class="movie-text-content similar-row-info">
                    <div class="similar-row-top" onclick="showSimilarTo('${mSafe}')">
                        <div class="similar-row-title"><b>${m.title}</b> <span class="card-year">(${m.year})</span></div>
                        <span class="type-pill ${mClass}">${mType}</span>
                    </div>
                    <div class="similar-row-desc" onclick="showSimilarTo('${mSafe}')">${m.desc}</div>
                    <div class="similar-row-actions">
                        <button type="button" class="card-btn btn-save ${mSaved ? 'active' : ''}" onclick="toggleSaveCard(this)">${mSaved ? '★ Saved' : '+ Save'}</button>
                        <button type="button" class="card-btn btn-watched ${mWatched ? 'active' : ''}" onclick="toggleWatchedCard(this)">${mWatched ? '✓ Watched' : '✓ Seen'}</button>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    detailEl.innerHTML = `
        <div class="detail-topbar">
            <button class="detail-back-btn" onclick="clearDiscoverSimilar()">← Back to Discover</button>
            <button class="detail-close-btn" onclick="clearDiscoverSimilar()" aria-label="Close">✕</button>
        </div>

        <div class="detail-hero movie-card-label ${isWatched ? 'card-is-watched' : ''}"
             data-title="${safeTitle}"
             data-year="${escapeAttr(seed.year)}"
             data-desc="${escapeAttr(seed.desc)}"
             data-poster="${escapeAttr(seed.poster || '')}"
             data-ismovie="${seed.is_movie ? 'true' : 'false'}"
             data-trailerid="${escapeAttr(seed.trailer_id || '')}">
            <div class="detail-hero-poster">
                <div class="poster-container"></div>
            </div>
            <div class="movie-text-content detail-hero-info">
                <div class="card-meta-row">
                    <span class="type-pill ${typeClass}">${typeLabel}</span>
                    <span class="card-year">${seed.year}</span>
                </div>
                <h2 class="detail-hero-title"><b>${seed.title}</b></h2>
                <div class="detail-tags">${tagsHtml}</div>
                <p class="detail-hero-desc">${seed.desc}</p>
                <div class="card-actions">
                    <button type="button" class="card-btn btn-save ${isSaved ? 'active' : ''}" onclick="toggleSaveCard(this)">${isSaved ? '★ Saved' : '+ Save'}</button>
                    <button type="button" class="card-btn btn-watched ${isWatched ? 'active' : ''}" onclick="toggleWatchedCard(this)">${isWatched ? '✓ Watched' : '✓ Seen'}</button>
                    <a class="card-btn btn-trailer" href="${trailerUrl}" target="_blank" rel="noopener">▶ Trailer</a>
                </div>
            </div>
        </div>

        <div class="experience-box">
            <div class="experience-header">
                <span class="experience-title">🧠 How did <b>${seed.title}</b> hit you?</span>
                <span class="experience-badge">Trains your Taste Map</span>
            </div>
            <textarea id="movieExperienceInput" class="experience-input" rows="2" placeholder="Share what you loved, hated, or how it made you feel... (e.g., 'Loved the lonely rain atmosphere and ending, hated the slow middle')">${escapeHtml(existingNote)}</textarea>
            <div class="experience-footer">
                <span id="experienceStatus" class="experience-status">${existingNote ? '✓ Saved to your taste profile' : 'Private • Used to personalize your AI picks'}</span>
                <button type="button" class="action-btn experience-save-btn" onclick="saveMovieExperience('${safeTitle}')">Save Feeling</button>
            </div>
        </div>

        <div class="similar-section-header">
            <span>More Like <b>${seed.title}</b></span>
            <button class="ask-more-ai-btn" onclick="askAIFromDiscover('More hidden gems like ${safeTitle}')">✨ Ask AI for Deeper Picks</button>
        </div>

        <div class="similar-list">
            ${similarRowsHtml}
        </div>
    `;

    setTimeout(injectPosters, 20);
    const discoverView = document.getElementById('discover-view');
    if (discoverView) discoverView.scrollTo({ top: 0, behavior: 'smooth' });
}

export function renderDiscoverGrid() {
    const browseWrap = document.getElementById('discover-browse-wrap');
    const detailEl = document.getElementById('discover-detail');
    const grid = document.getElementById('discover-grid');
    const loadMoreWrap = document.getElementById('discover-load-more-wrap');
    if (!grid) return;

    if (activeSimilarSeed) {
        renderDetailView(activeSimilarSeed);
        return;
    }

    if (browseWrap) browseWrap.style.display = 'flex';
    if (detailEl) {
        detailEl.style.display = 'none';
        detailEl.innerHTML = '';
    }

    const allItems = getFilteredItems();
    const state = getVaultState();
    const watchedSet = new Set((state.checkedMovies || []).map(t => t.toLowerCase()));
    const savedSet = new Set((state.watchlist || []).map(m => (m.title || "").toLowerCase()));

    if (allItems.length === 0) {
        const safeQ = escapeAttr(searchQuery.trim());
        grid.innerHTML = `
            <div class="discover-empty">
                <p>No local matches for <b>"${escapeHtml(searchQuery.trim())}"</b> yet.</p>
                <button class="action-btn" onclick="askAIFromDiscover('More movies or anime like ${safeQ}')">
                    ✨ Ask ChilliPick AI for more like "${escapeHtml(searchQuery.trim())}"
                </button>
            </div>
        `;
        if (loadMoreWrap) loadMoreWrap.innerHTML = '';
        return;
    }

    const items = allItems.slice(0, visibleLimit);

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
                 data-poster="${escapeAttr(m.poster || '')}"
                 data-ismovie="${m.is_movie ? 'true' : 'false'}">
                <div class="discover-poster-wrap" onclick="showSimilarTo('${safeTitle}')" title="Tap to open ${safeTitle}">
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

    if (loadMoreWrap) {
        if (items.length < allItems.length) {
            const remaining = allItems.length - items.length;
            loadMoreWrap.innerHTML = `
                <span class="discover-count-note">Showing ${items.length} of ${allItems.length} titles</span>
                <button type="button" class="action-btn" onclick="loadMoreDiscover()">Load More (+${Math.min(PAGE_SIZE, remaining)})</button>
            `;
        } else {
            loadMoreWrap.innerHTML = `<span class="discover-count-note">Showing all ${allItems.length} titles</span>`;
        }
    }

    setTimeout(injectPosters, 20);
}

export function loadMoreDiscover() {
    visibleLimit += PAGE_SIZE;
    renderDiscoverGrid();
}

export function setDiscoverCategory(cat) {
    activeCategory = cat;
    activeSimilarSeed = null;
    visibleLimit = PAGE_SIZE;
    renderCategoryPills();
    renderDiscoverGrid();
}

export function setDiscoverFormat(format, btn) {
    activeFormat = format;
    visibleLimit = PAGE_SIZE;
    document.querySelectorAll('.discover-fmt-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');
    renderDiscoverGrid();
}

export function handleDiscoverSearch(val) {
    searchQuery = val || "";
    activeSimilarSeed = null;
    visibleLimit = PAGE_SIZE;
    renderCategoryPills();
    renderDiscoverGrid();
}

export function showSimilarTo(title) {
    const seed = catalogData.find(m => m.title.toLowerCase() === (title || "").toLowerCase());
    if (!seed) return;
    activeSimilarSeed = seed;
    renderDiscoverGrid();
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
