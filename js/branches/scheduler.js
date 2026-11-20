// Branch: Daily Timing Slots & Schedule Engine

export function getCurrentSlotTag() {
    const now = new Date();
    const todayStr = now.toDateString();
    const mins = now.getHours() * 60 + now.getMinutes();

    if (mins >= 20 * 60 + 30) return todayStr + "-SLOT3-2030";
    if (mins >= 14 * 60) return todayStr + "-SLOT2-1400";
    if (mins >= 9 * 60) return todayStr + "-SLOT1-0900";
    const yesterday = new Date(now.getTime() - 86400000).toDateString();
    return yesterday + "-SLOT3-2030";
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

        await triggerPhoneNotification("Daily Picks", "Hey, got some movies for you! Wanna see?");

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
