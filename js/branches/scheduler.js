// Branch: Daily Timing Slots & Contextual Hook Scheduler
// Intelligently differentiates Weekdays (2 drops) vs Weekends (3 drops)

export function getCurrentSlotTag() {
    const now = new Date();
    const todayStr = now.toDateString();
    const day = now.getDay(); // 0 = Sunday, 6 = Saturday
    const mins = now.getHours() * 60 + now.getMinutes();
    const isWeekend = (day === 0 || day === 6);

    if (isWeekend) {
        // Weekend: 9:00 AM, 3:00 PM, 9:45 PM
        if (mins >= 21 * 60 + 45) return todayStr + "-WKND-SLOT3-2145";
        if (mins >= 15 * 60) return todayStr + "-WKND-SLOT2-1500";
        if (mins >= 9 * 60) return todayStr + "-WKND-SLOT1-0900";
        const yesterday = new Date(now.getTime() - 86400000).toDateString();
        return yesterday + "-WKND-SLOT3-2145";
    } else {
        // Weekday: 1:15 PM (Lunch), 9:30 PM (Prime Bedtime)
        if (mins >= 21 * 60 + 30) return todayStr + "-WKDY-SLOT2-2130";
        if (mins >= 13 * 60 + 15) return todayStr + "-WKDY-SLOT1-1315";
        const yesterday = new Date(now.getTime() - 86400000).toDateString();
        return yesterday + "-WKDY-SLOT2-2130";
    }
}

export function getHookingNotificationDetails() {
    const now = new Date();
    const day = now.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
    const mins = now.getHours() * 60 + now.getMinutes();

    // Weekend (Saturday & Sunday)
    if (day === 0 || day === 6) {
        if (mins >= 21 * 60) {
            return {
                title: day === 6 ? "🌌 Saturday Late Night Binge" : "🌙 Sunday Wind-Down",
                body: day === 6 
                    ? "No alarm tomorrow! Tonight's epic recommendation is ready 🍿"
                    : "Calm, gripping watch to ease you into the week ahead."
            };
        } else if (mins >= 14 * 60) {
            return {
                title: "🍿 Weekend Matinee",
                body: "Afternoon downtime: perfect moment for an anime or movie."
            };
        } else {
            return {
                title: day === 6 ? "☕ Lazy Saturday Morning" : "🥞 Sunday Serenity",
                body: day === 6
                    ? "Still in bed? Here's the coziest watch to start your weekend."
                    : "Slow coffee & a feel-good recommendation waiting for you."
            };
        }
    }

    // Weekdays (Monday - Friday)
    if (mins >= 20 * 60) {
        // Evening / Prime Time
        const eveningHooks = {
            1: { title: "🍿 Monday Decompress", body: "Survive Monday? You earned a great movie tonight." },
            2: { title: "🎬 Tuesday Chill Pick", body: "Dim the lights: your psychological taste match is ready." },
            3: { title: "🛋️ Midweek Unwind", body: "Halfway through the week. Relax with tonight's feature." },
            4: { title: "🌙 Almost Friday", body: "One more day to go! Relax with tonight's top recommendation." },
            5: { title: "🔥 Weekend Vault Unlocked", body: "Work is DONE! High-octane binging starts right now 🍿" }
        };
        return eveningHooks[day] || { title: "🍿 Prime Time Chill", body: "Tonight's top recommendation is ready!" };
    } else {
        // Lunch Break
        const lunchHooks = {
            1: { title: "🍱 Monday Fuel", body: "Power through your week with a quick lunch break pick." },
            2: { title: "☕ Quick Escape", body: "Mid-day breather: check out this hidden gem." },
            3: { title: "🐪 Wednesday Breather", body: "Lunchtime radar: add this to your watchlist for tonight." },
            4: { title: "🍱 Lunch Radar", body: "One tap to preview tonight's movie before heading back." },
            5: { title: "🎉 Friday Energy", body: "The weekend is almost here! Got your watchlist ready?" }
        };
        return lunchHooks[day] || { title: "🍱 Lunch Break Pick", body: "Need something good for your break? Check this out!" };
    }
}

function pickSpotlightMovie(state) {
    const watched = new Set((state.checkedMovies || []).map(t => t.toLowerCase()));
    const saved = new Set((state.watchlist || []).map(m => (m.title || "").toLowerCase()));

    const nextIdx = (state.interactedWithCurrent && state.currentPartIndex + 1 < (state.parts || []).length)
        ? state.currentPartIndex + 1
        : (state.currentPartIndex || 0);

    const candidatePart = (state.parts && state.parts[nextIdx]) || (state.parts && state.parts[0]) || [];
    const fresh = candidatePart.find(
        m => m && m.title && !watched.has(m.title.toLowerCase()) && !saved.has(m.title.toLowerCase())
    );
    return fresh || candidatePart[0] || null;
}

export async function checkDailySchedule({
    getVaultState,
    saveVaultState,
    triggerPhoneNotification,
    deliverNextPart,
    renderPartHTML,
    addMessage,
    injectPosters
}) {
    const state = getVaultState();
    if (!state.parts || state.parts.length === 0) return;

    const activeSlot = getCurrentSlotTag();
    if (!state.lastDropSlot) {
        state.lastDropSlot = activeSlot;
        saveVaultState(state);
        return;
    }

    if (state.lastDropSlot !== activeSlot) {
        state.lastDropSlot = activeSlot;
        saveVaultState(state);

        // Fetch dynamic, rich, hooked notification + 1 real spotlight title
        const hook = getHookingNotificationDetails();
        const spotlight = pickSpotlightMovie(state);

        if (spotlight && spotlight.title) {
            const yearTag = spotlight.year ? ` (${spotlight.year})` : "";
            const notifTitle = `${hook.title}: ${spotlight.title}${yearTag}`;
            const notifBody = spotlight.desc || hook.body;
            await triggerPhoneNotification(notifTitle, notifBody, spotlight);
        } else {
            await triggerPhoneNotification(hook.title, hook.body, null);
        }

        if (state.interactedWithCurrent) {
            await deliverNextPart("Daily Recommendations");
        } else {
            const currentPart = state.parts[state.currentPartIndex] || state.parts[0];
            addMessage(renderPartHTML(currentPart, state, "Your Recommendations"), "ai");
            setTimeout(injectPosters, 50);
        }
    }
}

export function initScheduler(handlers) {
    const runCheck = () => checkDailySchedule(handlers);
    runCheck();
    const intervalId = setInterval(runCheck, 30000);

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            runCheck();
        }
    });

    return intervalId;
}
