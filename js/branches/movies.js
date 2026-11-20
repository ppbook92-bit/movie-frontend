// Branch: Movie Data Processing (Deduplication, Shuffling & Slicing)

export function deduplicateMovies(movieList, excludedTitlesSet) {
    const seen = new Set(excludedTitlesSet);
    const unique = [];
    for (const item of movieList) {
        if (!item || !item.title) continue;
        const normTitle = item.title.trim().toLowerCase();
        if (!seen.has(normTitle)) {
            seen.add(normTitle);
            unique.push(item);
        }
    }
    return unique;
}

export function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

export function chunkIntoParts(array, size = 5) {
    const chunks = [];
    for (let i = 0; i < array.length; i += size) {
        chunks.push(array.slice(i, i + size));
    }
    return chunks;
}

export function recordPartShown(part, state) {
    if (!Array.isArray(part)) return;
    const checkedLower = new Set(state.checkedMovies.map(t => t.toLowerCase()));
    part.forEach(item => {
        if (item && item.title && !checkedLower.has(item.title.toLowerCase())) {
            const exists = state.uncheckedPool.some(m => m.title.toLowerCase() === item.title.toLowerCase());
            if (!exists) state.uncheckedPool.push(item);
        }
    });
}
