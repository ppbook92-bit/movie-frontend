// Branch: Immersive Home Shelves, Full-Bleed HD Hero Carousel, Search, Randomizer & Sort/Filter
import { getVaultState } from './storage.js';
import { registerCatalogPosters } from './posters.js';

const ALL_GENRES = [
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

const SHELVES = [
    { id: "top-picks", title: "Top Picks", mode: "ranked", filter: m => (m.rating || 0) >= 82 },
    { id: "top-anime", title: "Top Anime", mode: "ranked", filter: m => m.is_movie === false },
    { id: "top-series", title: "Top TV Series", mode: "ranked", filter: m => m.is_movie === true && (m.tags || []).includes("series") },
    { id: "top-movies", title: "Top Movies", mode: "ranked", filter: m => m.is_movie === true && !(m.tags || []).includes("series") },
    { id: "cozy-anime", title: "Cozy Anime", mode: "grid", filter: m => (m.categories || []).includes("Cozy Anime") },
    { id: "mind-bending", title: "Mind-Bending Sci-Fi", mode: "grid", filter: m => (m.categories || []).includes("Mind-Bending Sci-Fi") },
    { id: "hidden-gems", title: "Hidden Gems", mode: "ranked", filter: m => (m.categories || []).includes("Hidden Gems") },
    { id: "90s-thrillers", title: "90s Thrillers", mode: "grid", filter: m => (m.categories || []).includes("90s Thrillers") },
    { id: "dark-psych", title: "Dark Psychological", mode: "grid", filter: m => (m.categories || []).includes("Dark Psychological") },
    { id: "retro-anime", title: "Retro Anime", mode: "grid", filter: m => (m.categories || []).includes("Retro Anime") },
    { id: "action", title: "Action & Adventure", mode: "grid", filter: m => (m.categories || []).includes("Action & Adventure") },
    { id: "drama", title: "Emotional Drama", mode: "grid", filter: m => (m.categories || []).includes("Emotional Drama") },
    { id: "crime", title: "Crime & Mystery", mode: "grid", filter: m => (m.categories || []).includes("Crime & Mystery") },
    { id: "fantasy", title: "Fantasy", mode: "grid", filter: m => (m.categories || []).includes("Fantasy") },
    { id: "comedy", title: "Comedy & Feel-Good", mode: "grid", filter: m => (m.categories || []).includes("Comedy & Feel-Good") },
    { id: "horror", title: "Horror", mode: "grid", filter: m => (m.categories || []).includes("Horror") }
];

const RECENT_SEARCH_KEY = "chillipick_recent_searches_v1";
const PAGE_SIZE = 40;

let catalogData = [];
let heroItems = [];
let heroIndex = 0;
let heroTimer = null;

// Search & Filter state
let searchQuery = "";
let filterFormat = "all"; // all | movies | anime
let filterSort = "default"; // default | newest | oldest | az
let filterGenres = new Set();
let draftFormat = "all";
let draftSort = "default";
let draftGenres = new Set();
let visibleLimit = PAGE_SIZE;

// Active overlays
let activeSeeAllShelf = null;
let seeAllLimit = PAGE_SIZE;
let activeDetailSeed = null;

export async function loadCatalog() {
    if (catalogData.length > 0) return catalogData;
    try {
        const res = await fetch('data/catalog.json?v=5');
        if (!res.ok) throw new Error("Catalog fetch failed");
        catalogData = await res.json();
        registerCatalogPosters(catalogData);
    } catch (e) {
        console.log("Catalog load error:", e);
        catalogData = [];
    }
    return catalogData;
}

export function getCatalogData() {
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

function getTrailerUrl(item) {
    return item.trailer_id
        ? `https://www.youtube.com/watch?v=${encodeURIComponent(item.trailer_id)}`
        : `https://www.youtube.com/results?search_query=${encodeURIComponent(item.title + " " + (item.year || "") + " official trailer")}`;
}

function scoreSimilarity(seed, candidate) {
    if (!seed || !candidate || seed.title === candidate.title) return -1;
    let score = 0;
    const seedSim = (seed.similar || []).map(s => s.toLowerCase());
    if (seedSim.includes(candidate.title.toLowerCase())) score += 10;

    const seedTags = new Set((seed.tags || []).map(t => t.toLowerCase()));
    (candidate.tags || []).forEach(t => {
        if (seedTags.has(t.toLowerCase())) score += 2;
    });

    const seedCats = new Set(seed.categories || []);
    (candidate.categories || []).forEach(c => {
        if (seedCats.has(c)) score += 2;
    });

    if (Boolean(seed.is_movie) === Boolean(candidate.is_movie)) score += 1;
    return score;
}

function getSimilarItems(seed) {
    return catalogData
        .map(item => ({ item, score: scoreSimilarity(seed, item) }))
        .filter(x => x.score > 1)
        .sort((a, b) => b.score - a.score)
        .slice(0, 14)
        .map(x => x.item);
}

/* =========================================
   HERO CAROUSEL (PRIORITIZES FULL-HD POSTERS)
========================================= */
function pickHeroSpotlight() {
    const hdPool = catalogData.filter(m => m && typeof m.poster === 'string' && m.poster.startsWith('http'));
    const pool = hdPool.length >= 6 ? hdPool : catalogData.filter(m => m && m.poster);
    if (pool.length === 0) return [];

    const preferred = [
        "Suzume",
        "Your Name",
        "Whisper of the Heart",
        "Breaking Bad",
        "Attack on Titan",
        "Cowboy Bebop",
        "Spirited Away",
        "Stranger Things",
        "Frieren: Beyond Journey's End",
        "Dark"
    ];
    const picked = [];
    preferred.forEach(title => {
        const match = pool.find(m => m.title.toLowerCase() === title.toLowerCase());
        if (match) picked.push(match);
    });
    for (let i = 0; i < pool.length && picked.length < 8; i++) {
        if (!picked.some(p => p.title === pool[i].title)) {
            picked.push(pool[i]);
        }
    }
    return picked;
}

export function renderHeroCarousel() {
    const el = document.getElementById('hero-carousel');
    if (!el || catalogData.length === 0) return;

    if (heroItems.length === 0) {
        heroItems = pickHeroSpotlight();
    }

    const state = getVaultState();
    const savedSet = new Set((state.watchlist || []).map(m => (m.title || "").toLowerCase()));

    el.innerHTML = heroItems.map((m, idx) => {
        const isSaved = savedSet.has(m.title.toLowerCase());
        const safeTitle = escapeAttr(m.title);
        const genres = (m.categories && m.categories.length > 0 ? m.categories : [m.is_movie ? "Movie" : "Anime"]).slice(0, 3).join(", ");
        const trailerUrl = getTrailerUrl(m);

        return `
            <div class="hero-slide ${idx === heroIndex ? 'active' : ''}" onclick="showSimilarTo('${safeTitle}')">
                <img class="hero-bg-img" src="${escapeAttr(m.poster)}" alt="${safeTitle}">
                <div class="hero-gradient"></div>
                <div class="hero-content">
                    <h1 class="hero-title">${escapeHtml(m.title)}</h1>
                    <div class="hero-genres">${escapeHtml(genres)} • ${escapeHtml(String(m.year || ''))}</div>
                    <div class="hero-actions" onclick="event.stopPropagation()">
                        <a class="hero-btn-primary" href="${trailerUrl}" target="_blank" rel="noopener">▶ Trailer</a>
                        <button type="button" class="hero-btn-secondary ${isSaved ? 'saved' : ''}" onclick="quickToggleSave('${safeTitle}', this)">${isSaved ? '✓ My List' : '+ My List'}</button>
                    </div>
                </div>
            </div>
        `;
    }).join('') + `
        <div class="hero-dots">
            ${heroItems.map((_, idx) => `<button class="hero-dot ${idx === heroIndex ? 'active' : ''}" onclick="goToHeroSlide(${idx})" aria-label="Slide ${idx + 1}"></button>`).join('')}
        </div>
    `;

    startHeroAutoRotate();
}

function startHeroAutoRotate() {
    if (heroTimer) clearInterval(heroTimer);
    heroTimer = setInterval(() => {
        if (heroItems.length < 2) return;
        const homeView = document.getElementById('home-view');
        if (!homeView || !homeView.classList.contains('active')) return;
        goToHeroSlide((heroIndex + 1) % heroItems.length);
    }, 6500);
}

export function goToHeroSlide(idx) {
    heroIndex = idx;
    const slides = document.querySelectorAll('#hero-carousel .hero-slide');
    const dots = document.querySelectorAll('#hero-carousel .hero-dot');
    slides.forEach((s, i) => s.classList.toggle('active', i === heroIndex));
    dots.forEach((d, i) => d.classList.toggle('active', i === heroIndex));
}

/* =========================================
   HOME HORIZONTAL SHELVES
========================================= */
function renderPosterCard(m, watchedSet, extraClass = "shelf-card") {
    const safeTitle = escapeAttr(m.title);
    const isWatched = watchedSet.has(m.title.toLowerCase());
    const isSeries = m.is_movie && (m.tags || []).includes("series");
    const typeLabel = isSeries ? "SERIES" : (m.is_movie ? "MOVIE" : "ANIME");
    const typeClass = m.is_movie ? "movie-badge" : "";

    return `
        <div class="${extraClass}" onclick="showSimilarTo('${safeTitle}')">
            <div class="poster-frame">
                <img src="${escapeAttr(m.poster || '')}" alt="${safeTitle}" loading="lazy" decoding="async">
                <span class="poster-badge-tl ${typeClass}">${typeLabel}</span>
                ${isWatched ? '<span class="poster-badge-seen">✓</span>' : ''}
                ${m.year ? `<span class="poster-badge-bl">${escapeHtml(String(m.year))}</span>` : ''}
            </div>
            <div class="${extraClass === 'shelf-card' ? 'shelf-card-title' : 'grid-poster-title'}">${escapeHtml(m.title)}</div>
        </div>
    `;
}

export function renderHomeShelves() {
    const container = document.getElementById('home-shelves');
    if (!container) return;

    const state = getVaultState();
    const watchedSet = new Set((state.checkedMovies || []).map(t => t.toLowerCase()));

    const html = SHELVES.map(shelf => {
        const items = catalogData.filter(shelf.filter).slice(0, 15);
        if (items.length === 0) return '';

        return `
            <div class="shelf-block">
                <div class="section-row-head">
                    <span class="section-row-title">${escapeHtml(shelf.title)}</span>
                    <button class="text-green-btn" onclick="openSeeAll('${shelf.id}')">See all</button>
                </div>
                <div class="shelf-track">
                    ${items.map(m => renderPosterCard(m, watchedSet, "shelf-card")).join('')}
                </div>
            </div>
        `;
    }).join('');

    container.innerHTML = html;
}

/* =========================================
   "SEE ALL" FULL-SCREEN OVERLAY (RANKED OR 2-COL GRID)
========================================= */
export function openSeeAll(shelfId) {
    const shelf = SHELVES.find(s => s.id === shelfId);
    if (!shelf) return;
    activeSeeAllShelf = shelf;
    seeAllLimit = PAGE_SIZE;

    const overlay = document.getElementById('see-all-overlay');
    const titleEl = document.getElementById('see-all-title');
    if (titleEl) titleEl.textContent = shelf.title;
    if (overlay) overlay.style.display = 'flex';

    renderSeeAllContent();
}

export function closeSeeAll() {
    const overlay = document.getElementById('see-all-overlay');
    if (overlay) overlay.style.display = 'none';
    activeSeeAllShelf = null;
}

export function loadMoreSeeAll() {
    seeAllLimit += PAGE_SIZE;
    renderSeeAllContent();
}

function renderSeeAllContent() {
    const body = document.getElementById('see-all-body');
    if (!body || !activeSeeAllShelf) return;

    const allItems = catalogData.filter(activeSeeAllShelf.filter);
    const items = allItems.slice(0, seeAllLimit);
    const state = getVaultState();
    const watchedSet = new Set((state.checkedMovies || []).map(t => t.toLowerCase()));
    const savedSet = new Set((state.watchlist || []).map(m => (m.title || "").toLowerCase()));

    let inner = '';
    if (activeSeeAllShelf.mode === 'ranked') {
        inner = `<div class="ranked-list">` + items.map((m, idx) => {
            const safeTitle = escapeAttr(m.title);
            const isSaved = savedSet.has(m.title.toLowerCase());
            const isSeries = m.is_movie && (m.tags || []).includes("series");
            const typeLabel = isSeries ? "Series" : (m.is_movie ? "Movie" : "Anime");
            return `
                <div class="ranked-row" onclick="showSimilarTo('${safeTitle}')">
                    <div class="ranked-poster-wrap">
                        <div class="poster-frame">
                            <img src="${escapeAttr(m.poster || '')}" alt="${safeTitle}" loading="lazy" decoding="async">
                            <span class="poster-badge-tl ${m.is_movie ? 'movie-badge' : ''}">${typeLabel}</span>
                        </div>
                        <span class="ranked-number">${idx + 1}</span>
                    </div>
                    <div class="ranked-info">
                        <div class="ranked-title">${escapeHtml(m.title)}</div>
                        <div class="ranked-meta">${escapeHtml(String(m.year || ''))} | ${typeLabel}</div>
                        <div class="ranked-desc">${escapeHtml(m.desc || '')}</div>
                        <button type="button" class="ranked-mylist-btn ${isSaved ? 'saved' : ''}" onclick="event.stopPropagation(); quickToggleSave('${safeTitle}', this)">${isSaved ? '✓ My List' : '+ My List'}</button>
                    </div>
                </div>
            `;
        }).join('') + `</div>`;
    } else {
        inner = `<div class="poster-grid-2col">` +
            items.map(m => renderPosterCard(m, watchedSet, "grid-poster-card")).join('') +
            `</div>`;
    }

    const remaining = allItems.length - items.length;
    const footer = remaining > 0
        ? `<div class="discover-load-more-wrap"><span class="discover-count-note">Showing ${items.length} of ${allItems.length} titles</span><button class="action-btn" onclick="loadMoreSeeAll()">Load More (+${Math.min(PAGE_SIZE, remaining)})</button></div>`
        : `<div class="discover-load-more-wrap"><span class="discover-count-note">Showing all ${allItems.length} titles</span></div>`;

    body.innerHTML = inner + footer;
}

/* =========================================
   SEARCH + RECENT SEARCHES + RANDOMIZER + FILTER
========================================= */
function getRecentSearches() {
    try {
        return JSON.parse(localStorage.getItem(RECENT_SEARCH_KEY) || "[]");
    } catch (e) {
        return [];
    }
}

export function commitRecentSearch(val) {
    const q = (val || "").trim();
    if (q.length < 2) return;
    let list = getRecentSearches().filter(x => x.toLowerCase() !== q.toLowerCase());
    list.unshift(q);
    list = list.slice(0, 10);
    try { localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(list)); } catch (e) {}
    renderRecentSearches();
}

export function clearRecentSearches() {
    try { localStorage.removeItem(RECENT_SEARCH_KEY); } catch (e) {}
    renderRecentSearches();
}

export function useRecentSearch(q) {
    const input = document.getElementById('discoverSearch');
    if (input) input.value = q;
    handleDiscoverSearch(q);
}

export function clearSearchInput() {
    const input = document.getElementById('discoverSearch');
    if (input) input.value = "";
    handleDiscoverSearch("");
}

function renderRecentSearches() {
    const section = document.getElementById('recent-searches-section');
    const chips = document.getElementById('recent-searches-chips');
    if (!section || !chips) return;
    const list = getRecentSearches();
    if (list.length === 0) {
        section.style.display = 'none';
        return;
    }
    section.style.display = 'block';
    chips.innerHTML = list.map(q =>
        `<button class="recent-chip" onclick="useRecentSearch('${escapeAttr(q)}')">🔍 ${escapeHtml(q)}</button>`
    ).join('');
}

function renderTopSearches() {
    const listEl = document.getElementById('top-searches-list');
    if (!listEl) return;
    const hdPicks = catalogData.filter(m => m && typeof m.poster === 'string' && m.poster.startsWith('http') && (m.rating || 0) >= 82);
    const picks = (hdPicks.length >= 12 ? hdPicks : catalogData).slice(0, 12);
    listEl.innerHTML = picks.map(m => {
        const safeTitle = escapeAttr(m.title);
        const isSeries = m.is_movie && (m.tags || []).includes("series");
        const typeLabel = isSeries ? "Series" : (m.is_movie ? "Movie" : "Anime");
        return `
            <div class="top-search-row" onclick="showSimilarTo('${safeTitle}')">
                <div class="top-search-thumb">
                    <img src="${escapeAttr(m.banner || m.poster || '')}" alt="${safeTitle}" loading="lazy" decoding="async">
                </div>
                <div class="top-search-info">
                    <div class="top-search-title">${escapeHtml(m.title)}</div>
                    <div class="top-search-sub">${escapeHtml(String(m.year || ''))} • ${typeLabel}</div>
                </div>
                <span class="top-search-go">▶</span>
            </div>
        `;
    }).join('');
}

function hasActiveFilters() {
    return filterFormat !== "all" || filterSort !== "default" || filterGenres.size > 0;
}

function getFilteredSearchItems() {
    let items = [...catalogData];

    if (filterFormat === "movies") items = items.filter(m => m.is_movie === true && !(m.tags || []).includes("series"));
    else if (filterFormat === "series") items = items.filter(m => m.is_movie === true && (m.tags || []).includes("series"));
    else if (filterFormat === "anime") items = items.filter(m => m.is_movie === false);

    if (filterGenres.size > 0) {
        items = items.filter(m => {
            const cats = m.categories || [];
            return Array.from(filterGenres).some(g => cats.includes(g));
        });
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
        if (exactMatch && directMatches.length <= 3 && !hasActiveFilters()) {
            const related = items
                .map(item => ({ item, score: scoreSimilarity(exactMatch, item) }))
                .filter(x => x.score >= 3 && !directMatches.some(d => d.title === x.item.title))
                .sort((a, b) => b.score - a.score)
                .slice(0, 6)
                .map(x => x.item);
            items = [...directMatches, ...related];
        } else {
            items = directMatches;
        }
    }

    if (filterSort === "newest") {
        items.sort((a, b) => (parseInt(b.year) || 0) - (parseInt(a.year) || 0));
    } else if (filterSort === "oldest") {
        items.sort((a, b) => (parseInt(a.year) || 9999) - (parseInt(b.year) || 9999));
    } else if (filterSort === "az") {
        items.sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    }

    return items;
}

export function renderDiscoverGrid() {
    const defaultWrap = document.getElementById('search-default-content');
    const resultsWrap = document.getElementById('search-results-wrap');
    const grid = document.getElementById('discover-grid');
    const loadMoreWrap = document.getElementById('discover-load-more-wrap');
    const filterDot = document.getElementById('filterActiveDot');
    const clearBtn = document.getElementById('searchClearBtn');
    const summaryEl = document.getElementById('active-filter-summary');

    if (clearBtn) clearBtn.style.display = searchQuery.trim() ? 'block' : 'none';
    if (filterDot) filterDot.style.display = hasActiveFilters() ? 'block' : 'none';

    const showResults = Boolean(searchQuery.trim()) || hasActiveFilters();
    if (!showResults) {
        if (defaultWrap) defaultWrap.style.display = 'block';
        if (resultsWrap) resultsWrap.style.display = 'none';
        renderRecentSearches();
        renderTopSearches();
        return;
    }

    if (defaultWrap) defaultWrap.style.display = 'none';
    if (resultsWrap) resultsWrap.style.display = 'block';
    if (!grid) return;

    if (summaryEl) {
        const pills = [];
        if (filterFormat !== "all") {
            const labelMap = { movies: "Movies", series: "TV Series", anime: "Anime" };
            pills.push(labelMap[filterFormat] || filterFormat);
        }
        if (filterSort !== "default") pills.push(`Sort: ${filterSort}`);
        filterGenres.forEach(g => pills.push(g));
        summaryEl.innerHTML = pills.map(p => `<span class="active-filter-tag">${escapeHtml(p)}</span>`).join('');
    }

    const allItems = getFilteredSearchItems();
    const state = getVaultState();
    const watchedSet = new Set((state.checkedMovies || []).map(t => t.toLowerCase()));

    if (allItems.length === 0) {
        const safeQ = escapeAttr(searchQuery.trim() || Array.from(filterGenres).join(', '));
        grid.innerHTML = `
            <div class="discover-empty">
                <p>No local matches for <b>"${escapeHtml(searchQuery.trim() || 'your filters')}"</b>.</p>
                <button class="action-btn" onclick="askAIFromDiscover('Recommend hidden gems like ${safeQ}')">
                    ✨ Ask ChilliPick AI Instead
                </button>
            </div>
        `;
        if (loadMoreWrap) loadMoreWrap.innerHTML = '';
        return;
    }

    const items = allItems.slice(0, visibleLimit);
    grid.innerHTML = items.map(m => renderPosterCard(m, watchedSet, "grid-poster-card")).join('');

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
}

export function loadMoreDiscover() {
    visibleLimit += PAGE_SIZE;
    renderDiscoverGrid();
}

export function handleDiscoverSearch(val) {
    searchQuery = val || "";
    visibleLimit = PAGE_SIZE;
    renderDiscoverGrid();
}

export function pickRandomTitle() {
    if (catalogData.length === 0) return;
    const pool = getFilteredSearchItems();
    const list = pool.length > 0 ? pool : catalogData;
    const randomItem = list[Math.floor(Math.random() * list.length)];
    if (randomItem) showSimilarTo(randomItem.title);
}

/* =========================================
   SORT & FILTER MODAL
========================================= */
export function openFilterModal() {
    draftFormat = filterFormat;
    draftSort = filterSort;
    draftGenres = new Set(filterGenres);
    const modal = document.getElementById('filter-modal');
    if (modal) modal.style.display = 'flex';
    renderFilterModalBody();
}

export function closeFilterModal() {
    const modal = document.getElementById('filter-modal');
    if (modal) modal.style.display = 'none';
}

function renderFilterModalBody() {
    const body = document.getElementById('filter-modal-body');
    if (!body) return;

    const formats = [
        { id: "all", label: "All" },
        { id: "anime", label: "Anime" },
        { id: "movies", label: "Movies" },
        { id: "series", label: "TV Series" }
    ];
    const sorts = [
        { id: "default", label: "Default" },
        { id: "newest", label: "Newest" },
        { id: "oldest", label: "Oldest" },
        { id: "az", label: "A–Z" }
    ];

    body.innerHTML = `
        <div>
            <div class="filter-group-title">Type</div>
            <div class="filter-pill-grid">
                ${formats.map(f => `<button class="filter-pill ${draftFormat === f.id ? 'active' : ''}" onclick="toggleFilterFormat('${f.id}')">${f.label}</button>`).join('')}
            </div>
        </div>
        <div>
            <div class="filter-group-title">Sort</div>
            <div class="filter-pill-grid">
                ${sorts.map(s => `<button class="filter-pill ${draftSort === s.id ? 'active' : ''}" onclick="toggleFilterSort('${s.id}')">${s.label}</button>`).join('')}
            </div>
        </div>
        <div>
            <div class="filter-group-title">Genres &amp; Vibes</div>
            <div class="filter-pill-grid">
                ${ALL_GENRES.map(g => `<button class="filter-pill ${draftGenres.has(g) ? 'active' : ''}" onclick="toggleFilterGenre('${escapeAttr(g)}')">${escapeHtml(g)}</button>`).join('')}
            </div>
        </div>
    `;
}

export function toggleFilterFormat(fmt) {
    draftFormat = fmt;
    renderFilterModalBody();
}

export function toggleFilterSort(sort) {
    draftSort = sort;
    renderFilterModalBody();
}

export function toggleFilterGenre(genre) {
    if (draftGenres.has(genre)) draftGenres.delete(genre);
    else draftGenres.add(genre);
    renderFilterModalBody();
}

export function resetFilters() {
    draftFormat = "all";
    draftSort = "default";
    draftGenres.clear();
    renderFilterModalBody();
}

export function applyFilters() {
    filterFormat = draftFormat;
    filterSort = draftSort;
    filterGenres = new Set(draftGenres);
    visibleLimit = PAGE_SIZE;
    closeFilterModal();
    renderDiscoverGrid();
}

/* =========================================
   HERO DETAIL SPOTLIGHT OVERLAY
========================================= */
export function showSimilarTo(title) {
    const seed = catalogData.find(m => m.title.toLowerCase() === (title || "").toLowerCase());
    if (!seed) return;
    activeDetailSeed = seed;
    renderDetailOverlay(seed);
}

export function clearDiscoverSimilar() {
    const detailEl = document.getElementById('discover-detail');
    if (detailEl) {
        detailEl.style.display = 'none';
        detailEl.innerHTML = '';
    }
    activeDetailSeed = null;
}

function renderDetailOverlay(seed) {
    const detailEl = document.getElementById('discover-detail');
    if (!detailEl) return;

    const state = getVaultState();
    const watchedSet = new Set((state.checkedMovies || []).map(t => t.toLowerCase()));
    const savedSet = new Set((state.watchlist || []).map(m => (m.title || "").toLowerCase()));
    const existingNote = (state.movieNotes && state.movieNotes[seed.title]) || "";

    const isWatched = watchedSet.has(seed.title.toLowerCase());
    const isSaved = savedSet.has(seed.title.toLowerCase());
    const isSeries = seed.is_movie && (seed.tags || []).includes("series");
    const typeLabel = isSeries ? "TV Series" : (seed.is_movie ? "Movie" : "Anime");
    const safeTitle = escapeAttr(seed.title);
    const trailerUrl = getTrailerUrl(seed);
    const tagsHtml = (seed.categories || []).map(c => `<span class="detail-tag">${escapeHtml(c)}</span>`).join('');
    const similarList = getSimilarItems(seed);

    detailEl.innerHTML = `
        <div class="detail-float-bar">
            <button class="icon-btn" onclick="clearDiscoverSimilar()" aria-label="Back">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
            </button>
            <button class="icon-btn" onclick="clearDiscoverSimilar()" aria-label="Close">✕</button>
        </div>

        <div class="detail-hero-banner">
            <div class="detail-hero-blur" style="background-image:url('${escapeAttr(seed.banner || seed.poster || '')}')"></div>
            <div class="detail-hero-fade"></div>
            <div class="detail-hero-inner movie-card-label" style="background:transparent;border:none;flex-direction:column;padding:0;margin:0;"
                 data-title="${safeTitle}"
                 data-year="${escapeAttr(String(seed.year || ''))}"
                 data-desc="${escapeAttr(seed.desc || '')}"
                 data-poster="${escapeAttr(seed.poster || '')}"
                 data-ismovie="${seed.is_movie ? 'true' : 'false'}">
                <div class="detail-poster-card">
                    <img src="${escapeAttr(seed.poster || '')}" alt="${safeTitle}">
                </div>
                <h2 class="detail-hero-title">${escapeHtml(seed.title)}</h2>
                <div class="detail-tags">
                    <span class="detail-tag">${typeLabel} • ${escapeHtml(String(seed.year || ''))}</span>
                    ${tagsHtml}
                </div>
                <p class="detail-hero-desc">${escapeHtml(seed.desc || '')}</p>
                <div class="detail-action-row">
                    <a class="hero-btn-primary" href="${trailerUrl}" target="_blank" rel="noopener">▶ Trailer</a>
                    <button type="button" class="hero-btn-secondary btn-save ${isSaved ? 'saved active' : ''}" onclick="toggleSaveCard(this)">${isSaved ? '✓ My List' : '+ My List'}</button>
                    <button type="button" class="hero-btn-secondary btn-watched ${isWatched ? 'saved active' : ''}" onclick="toggleWatchedCard(this)">${isWatched ? '✓ Watched' : '✓ Seen'}</button>
                </div>
            </div>
        </div>

        <div class="detail-body-wrap">
            <div class="experience-box">
                <div class="experience-header">
                    <span class="experience-title">🧠 How did <b>${escapeHtml(seed.title)}</b> hit you?</span>
                    <span class="experience-badge">Trains your Taste Map</span>
                </div>
                <textarea id="movieExperienceInput" class="experience-input" rows="2" placeholder="Share what you loved, hated, or how it made you feel...">${escapeHtml(existingNote)}</textarea>
                <div class="experience-footer">
                    <span id="experienceStatus" class="experience-status ${existingNote ? 'saved' : ''}">${existingNote ? '✓ Saved to your taste profile' : 'Private • Personalizes your AI picks'}</span>
                    <button type="button" class="action-btn" onclick="saveMovieExperience('${safeTitle}')">Save Feeling</button>
                </div>
            </div>

            <div class="similar-section-header">
                <span>More Like This</span>
                <button class="ask-more-ai-btn" onclick="clearDiscoverSimilar(); askAIFromDiscover('More hidden gems like ${safeTitle}')">✨ Ask AI</button>
            </div>

            <div class="similar-shelf">
                ${similarList.map(m => renderPosterCard(m, watchedSet, "shelf-card")).join('')}
            </div>
        </div>
    `;

    detailEl.style.display = 'block';
    detailEl.scrollTop = 0;
}

export async function initDiscover() {
    await loadCatalog();
    renderHeroCarousel();
    renderHomeShelves();
    renderDiscoverGrid();

    const homeScroll = document.getElementById('home-scroll');
    const homeTopbar = document.getElementById('home-topbar');
    if (homeScroll && homeTopbar) {
        homeScroll.addEventListener('scroll', () => {
            homeTopbar.classList.toggle('scrolled', homeScroll.scrollTop > 40);
        }, { passive: true });
    }
}
