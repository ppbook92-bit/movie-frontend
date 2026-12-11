// Branch: Local-First WebP Poster & Direct Trailer Engine
import { CONFIG } from '../config.js';

const POSTER_CACHE_KEY = 'chillipick_poster_cache_v2';
const TRAILER_CACHE_KEY = 'chillipick_trailer_cache_v2';

let posterCache = {};
let trailerCache = {};
const catalogPosterMap = new Map();

try {
    posterCache = JSON.parse(localStorage.getItem(POSTER_CACHE_KEY) || '{}');
} catch (e) {
    posterCache = {};
}

try {
    trailerCache = JSON.parse(localStorage.getItem(TRAILER_CACHE_KEY) || '{}');
} catch (e) {
    trailerCache = {};
}

export function registerCatalogPosters(catalog) {
    if (!Array.isArray(catalog)) return;
    catalog.forEach((item) => {
        if (!item || !item.title || !item.poster) return;
        const titleLow = item.title.trim().toLowerCase();
        const typePrefix = item.is_movie ? 'm' : 'a';
        catalogPosterMap.set(`${typePrefix}:${titleLow}`, item.poster);
        if (!catalogPosterMap.has(`any:${titleLow}`)) {
            catalogPosterMap.set(`any:${titleLow}`, item.poster);
        }
    });
}

function savePosterCache() {
    try {
        localStorage.setItem(POSTER_CACHE_KEY, JSON.stringify(posterCache));
    } catch (e) {}
}

function saveTrailerCache() {
    try {
        localStorage.setItem(TRAILER_CACHE_KEY, JSON.stringify(trailerCache));
    } catch (e) {}
}

export async function fetchWithTimeout(url, options = {}, ms = 3000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    options.signal = controller.signal;
    try {
        const res = await fetch(url, options);
        clearTimeout(timer);
        return await res.json();
    } catch (e) {
        clearTimeout(timer);
        return null;
    }
}

async function fetchAniList(q) {
    if (!q || q.length < 2) return { imgUrl: "", trailerId: "" };
    const query = `query ($search: String) { Media (search: $search, type: ANIME) { coverImage { extraLarge large } trailer { id site } } }`;
    const d = await fetchWithTimeout("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ query: query, variables: { search: q } })
    }, 2500);
    if (d && d.data && d.data.Media) {
        const media = d.data.Media;
        const imgUrl = media.coverImage ? (media.coverImage.extraLarge || media.coverImage.large || "") : "";
        const trailerId = (media.trailer && media.trailer.site === "youtube" && media.trailer.id) ? media.trailer.id : "";
        return { imgUrl, trailerId };
    }
    return { imgUrl: "", trailerId: "" };
}

async function fetchMoviesAndShows(q) {
    if (!q || q.length < 2) return "";
    const d = await fetchWithTimeout(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=movie&limit=1`, { method: "GET" }, 2000);
    if (d && d.results && d.results.length > 0 && d.results[0].artworkUrl100) {
        return d.results[0].artworkUrl100.replace('100x100bb', '600x900bb');
    }
    const tv = await fetchWithTimeout(`https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(q)}`, { method: "GET" }, 2000);
    if (tv && tv.image) {
        return tv.image.original || tv.image.medium;
    }
    return "";
}

function applyDirectTrailerLink(label, trailerId) {
    if (!trailerId) return;
    const trailerBtn = label.querySelector('.btn-trailer');
    if (trailerBtn) {
        trailerBtn.href = `https://www.youtube.com/watch?v=${encodeURIComponent(trailerId)}`;
    }
}

export async function injectPosters() {
    const labels = document.querySelectorAll('.movie-card-label:not(.processed)');
    if (labels.length === 0) return;

    labels.forEach(label => {
        label.classList.add('processed');
        const posterContainer = label.querySelector('.poster-container');
        if (posterContainer && !label.dataset.poster) {
            posterContainer.innerHTML = `<div class="poster-loading">⏳</div>`;
        }
    });

    const promises = Array.from(labels).map(async (label) => {
        const textContentDiv = label.querySelector('.movie-text-content');
        const posterContainer = label.querySelector('.poster-container');
        if (!textContentDiv || !posterContainer) return;

        let isMovieTag = label.dataset.ismovie === "true";
        let cleanTitle = (label.dataset.title || "").trim();
        if (!cleanTitle) {
            const boldTag = textContentDiv.querySelector('b');
            if (boldTag) {
                cleanTitle = boldTag.innerText.replace(/\(\d{4}\)/g, '').trim();
            } else {
                let rawText = textContentDiv.innerText || textContentDiv.textContent;
                cleanTitle = rawText.split(/\(\d{4}\)|\-/)[0].trim();
            }
        }

        if (!cleanTitle) return;

        const titleLow = cleanTitle.toLowerCase();
        const cacheKey = `${isMovieTag ? 'm' : 'a'}:${titleLow}`;

        // 1. Local WebP poster priority (from data-poster or local 916-title catalog)
        let imgUrl = (label.dataset.poster || "").trim()
            || catalogPosterMap.get(cacheKey)
            || catalogPosterMap.get(`any:${titleLow}`)
            || CONFIG.CUSTOM_POSTERS[cleanTitle]
            || posterCache[cacheKey];

        let trailerId = (label.dataset.trailerid || "").trim() || trailerCache[cacheKey] || "";

        if (trailerId) {
            applyDirectTrailerLink(label, trailerId);
        }

        // 2. External fallback ONLY for uncataloged AI-chat recommendations
        if (!imgUrl || (!isMovieTag && !trailerId && label.querySelector('.btn-trailer'))) {
            let variant1 = cleanTitle;
            let variant2 = cleanTitle.split(/[:\/–—]/)[0].trim();
            let variant3 = variant2.split(' ').slice(0, 2).join(' ');

            let queries = [variant1, variant2, variant3];
            for (let q of queries) {
                if (!q) continue;
                if (isMovieTag) {
                    if (!imgUrl) {
                        imgUrl = await fetchMoviesAndShows(q);
                        if (imgUrl) {
                            posterCache[cacheKey] = imgUrl;
                            savePosterCache();
                            break;
                        }
                    }
                } else {
                    const res = await fetchAniList(q);
                    if (res.imgUrl && !imgUrl) {
                        imgUrl = res.imgUrl;
                        posterCache[cacheKey] = imgUrl;
                        savePosterCache();
                    }
                    if (res.trailerId && !trailerId) {
                        trailerId = res.trailerId;
                        trailerCache[cacheKey] = trailerId;
                        saveTrailerCache();
                        applyDirectTrailerLink(label, trailerId);
                    }
                    if (imgUrl) break;
                }
            }
        }

        const fallbackHtml = `<a class="poster-fallback-link" href="https://www.google.com/search?q=${encodeURIComponent(cleanTitle + " poster")}" target="_blank" rel="noopener"><div class="poster-fallback"><span class="poster-fallback-icon">🔍</span><span class="poster-fallback-text">View Poster</span></div></a>`;

        if (!imgUrl) {
            posterContainer.innerHTML = fallbackHtml;
            return;
        }

        const img = document.createElement('img');
        img.src = imgUrl;
        img.alt = cleanTitle;
        img.className = 'poster-img';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.onerror = () => {
            posterContainer.innerHTML = fallbackHtml;
        };
        posterContainer.innerHTML = '';
        posterContainer.appendChild(img);
    });

    await Promise.all(promises);
}
