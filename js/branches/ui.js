// Branch: UI Rendering & DOM Manipulation

export function retireOldNextButtons() {
    document.querySelectorAll('.next-wrap').forEach(el => el.remove());
}

export function addMessage(text, sender, chatContainer) {
    const chat = chatContainer || document.getElementById("chat-container");
    if (!chat) return null;

    if (sender === "ai" && typeof text === "string" && text.includes("next-wrap")) {
        retireOldNextButtons();
    }
    const div = document.createElement("div");
    div.className = `message msg-${sender}`;
    div.innerHTML = text;
    chat.appendChild(div);
    chat.scrollTop = chat.scrollHeight;
    return div;
}

export function showTyping(text, chatContainer) {
    const chat = chatContainer || document.getElementById("chat-container");
    if (!chat) return null;

    const id = "typing-" + Date.now();
    const div = document.createElement("div");
    div.id = id;
    div.className = "message msg-ai";
    div.innerHTML = `<i>${text}</i>`;
    chat.appendChild(div);
    chat.scrollTop = chat.scrollHeight;
    return id;
}

export function removeTyping(typingId) {
    if (!typingId) return;
    const indicator = document.getElementById(typingId);
    if (indicator) indicator.remove();
}

export function renderPartHTML(part, state, customHeader = "Your Recommendations") {
    let cards = "";
    const watchedSet = new Set(state.checkedMovies || []);
    const savedSet = new Set((state.watchlist || []).map(m => m.title));

    (part || []).forEach(rec => {
        const rawTitle = rec.title || "Unknown";
        const safeTitle = rawTitle.replace(/"/g, '&quot;');
        const safeDesc = (rec.desc || "").replace(/"/g, '&quot;');
        const year = rec.year || "N/A";
        const desc = rec.desc || "";
        const isMovie = rec.is_movie !== false;
        const isMovieStr = isMovie ? "true" : "false";
        const typeLabel = isMovie ? "Movie" : "Anime";

        const isWatched = watchedSet.has(rawTitle);
        const isSaved = savedSet.has(rawTitle);
        const trailerUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(rawTitle + " " + year + " official trailer")}`;

        cards += `
        <div class="movie-card-label ${isWatched ? 'card-is-watched' : ''}"
             data-ismovie="${isMovieStr}"
             data-title="${safeTitle}"
             data-year="${year}"
             data-desc="${safeDesc}">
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
                    <button class="card-btn btn-save ${isSaved ? 'active' : ''}" onclick="toggleSaveCard(this)">
                        ${isSaved ? '★ Saved' : '+ Save'}
                    </button>
                    <button class="card-btn btn-watched ${isWatched ? 'active' : ''}" onclick="toggleWatchedCard(this)">
                        ${isWatched ? '✓ Watched' : '✓ Seen'}
                    </button>
                    <a class="card-btn btn-trailer" href="${trailerUrl}" target="_blank" rel="noopener">▶ Trailer</a>
                </div>
            </div>
        </div>`;
    });

    const totalParts = (state.parts && state.parts.length) ? state.parts.length : 1;
    const currentNum = (state.currentPartIndex || 0) + 1;
    const prevBtnHtml = (state.currentPartIndex > 0)
        ? `<button class="action-btn nav-prev-btn" onclick="deliverPrevPart()">⬅ Previous</button>`
        : ``;

    return `
    <div class="part-header">
        <span>${customHeader}</span>
        <span class="part-counter">Part ${currentNum}/${totalParts}</span>
    </div>
    ${cards}
    <div class="next-wrap">
        ${prevBtnHtml}
        <button class="action-btn nav-next-btn" onclick="deliverNextPart()">Next Recommendations ➡</button>
    </div>`;
}
