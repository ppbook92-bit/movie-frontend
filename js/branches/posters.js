// Branch: Poster Fetching Engine (AniList GraphQL, iTunes, TVMaze & Fallbacks)
import { CONFIG } from '../config.js';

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
            posterContainer.style.width = '90px';
            posterContainer.innerHTML = `<div style="width:90px; height:130px; background:#161b22; border-radius:6px; border:1px solid #30363d; display:flex; align-items:center; justify-content:center; font-size:12px; color:#00ffcc;">⏳</div>`;
        }
    });

    const promises = Array.from(labels).map(async (label) => {
        const textContentDiv = label.querySelector('.movie-text-content');
        const posterContainer = label.querySelector('.poster-container');
        if (!textContentDiv || !posterContainer) return;

        let isMovieTag = label.dataset.ismovie === "true";
        let cleanTitle = "";
        const boldTag = textContentDiv.querySelector('b');
        if (boldTag) {
            cleanTitle = boldTag.innerText.replace(/\(\d{4}\)/g, '').trim();
        } else {
            let rawText = textContentDiv.innerText || textContentDiv.textContent;
            cleanTitle = rawText.split(/\(\d{4}\)|\-/)[0].trim();
        }

        if (!cleanTitle) return;

        let imgUrl = CONFIG.CUSTOM_POSTERS[cleanTitle];

        if (!imgUrl) {
            let variant1 = cleanTitle;
            let variant2 = cleanTitle.split(/[:\/–—]/)[0].trim();
            let variant3 = variant2.split(' ').slice(0, 2).join(' ');

            let queries = [variant1, variant2, variant3];
            for (let q of queries) {
                if (!q) continue;
                imgUrl = isMovieTag ? await fetchMoviesAndShows(q) : await fetchAniList(q);
                if (imgUrl) break;
            }
        }

        const fallbackHtml = `<a href='https://www.google.com/search?q=${encodeURIComponent(cleanTitle + " poster")}' target='_blank' style='text-decoration:none;'><div style='width:90px; height:130px; background:linear-gradient(135deg, #1f2937, #111827); border-radius:6px; border:1px solid #374151; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:5px;'><span style='font-size:24px; margin-bottom:4px;'>🔍</span><span style='font-size:24px; color:#00ffcc; font-weight:bold; font-size:12px;'>Tap Here</span></div></a>`;

        if (!imgUrl) {
            posterContainer.innerHTML = fallbackHtml;
            return;
        }

        posterContainer.innerHTML = `<img src="${imgUrl}" style="width:90px; height:130px; border-radius:6px; box-shadow: 0 4px 10px rgba(0,0,0,0.5); object-fit:cover; display:block;" onerror="this.onerror=null; this.parentElement.innerHTML = \`${fallbackHtml}\`;">`;
    });

    await Promise.all(promises);
}
