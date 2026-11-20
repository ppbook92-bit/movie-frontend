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
    (part || []).forEach(rec => {
        const rawTitle = rec.title || "Unknown";
        const safeTitle = rawTitle.replace(/"/g, '&quot;');
        const year = rec.year || "N/A";
        const desc = rec.desc || "";
        const isMovieStr = rec.is_movie !== false ? "true" : "false";
        const isChecked = (state.checkedMovies || []).includes(rawTitle) ? "checked" : "";

        cards += `
        <div class="movie-card-label" data-ismovie="${isMovieStr}">
            <div class="poster-column">
                <input type="checkbox" class="watch-check" value="${safeTitle}" onchange="syncCheck(this)" ${isChecked}>
                <div class="poster-container"></div>
            </div>
            <div class="movie-text-content">
                <b>${rawTitle}</b> (${year}) - ${desc}
            </div>
        </div>`;
    });

    const totalParts = (state.parts && state.parts.length) ? state.parts.length : 1;
    const currentNum = (state.currentPartIndex || 0) + 1;
    const prevBtnHtml = (state.currentPartIndex > 0)
        ? `<button class="action-btn" style="display:inline-block; background:#30363d; color:white; border:1px solid #484f58; padding:8px 14px; border-radius:6px; font-weight:bold; cursor:pointer; margin-right:8px;" onclick="deliverPrevPart()">⬅ Previous</button>`
        : ``;

    return `
    <div style="margin-bottom: 8px; font-weight: bold; color: #00ffcc; display:flex; justify-content:space-between; align-items:center;">
        <span>${customHeader}</span>
        <span style="font-size: 11px; color: #8b949e;">Part ${currentNum}/${totalParts}</span>
    </div>
    ${cards}
    <div class="next-wrap" style="margin-top: 10px; text-align: center;">
        ${prevBtnHtml}
        <button class="action-btn" style="display:inline-block; background:#238636; color:white; border:none; padding:8px 16px; border-radius:6px; font-weight:bold; cursor:pointer;" onclick="deliverNextPart()">Next Recommendations ➡</button>
    </div>`;
}
