// Branch: Poster Fetching Engine (AniList GraphQL, iTunes, TVMaze & Local Cache)
import { CONFIG } from '../config.js';

const POSTER_CACHE_KEY = 'chillipick_poster_cache_v1';
let posterCache = {};
try {
    posterCache = JSON.parse(localStorage.getItem(POSTER_CACHE_KEY) || '{}');
} catch (e) {
    posterCache = {};
}

function savePosterCache() {
    try {
        localStorage.setItem(POSTER_CACHE_KEY, JSON.stringify(posterCache));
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
    if (!q || q.length < 2) return "";
    const query = `query ($search: String) { Media (search: $search, type: ANIME) { coverImage { extraLarge large } } }`;
    const d = await fetchWithTimeout("https://graphql.anilist.co", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({ query: query, variables: { search: q } })
    }, 2500);
    if (d && d.data && d.data.Media && d.data.Media.coverImage) {
        return d.data.Media.coverImage.extraLarge || d.data.Media.coverImage.large;
    }
    return "";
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

export async function injectPosters() {
    const labels = document.querySelectorAll('.movie-card-label:not(.processed)');
    if (labels.length === 0) return;

    labels.forEach(label => {
        label.classList.add('processed');
        const posterContainer = label.querySelector('.poster-container');
        if (posterContainer) {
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

        const cacheKey = `${isMovieTag ? 'm' : 'a'}:${cleanTitle.toLowerCase()}`;
        let imgUrl = CONFIG.CUSTOM_POSTERS[cleanTitle] || posterCache[cacheKey];

        if (!imgUrl) {
            let variant1 = cleanTitle;
            let variant2 = cleanTitle.split(/[:\/–—]/)[0].trim();
            let variant3 = variant2.split(' ').slice(0, 2).join(' ');

            let queries = [variant1, variant2, variant3];
            for (let q of queries) {
                if (!q) continue;
                imgUrl = isMovieTag ? await fetchMoviesAndShows(q) : await fetchAniList(q);
                if (imgUrl) {
                    posterCache[cacheKey] = imgUrl;
                    savePosterCache();
                    break;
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
        img.onerror = () => {
            posterContainer.innerHTML = fallbackHtml;
        };
        posterContainer.innerHTML = '';
        posterContainer.appendChild(img);
    });

    await Promise.all(promises);
}
