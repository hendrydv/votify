// Bewust geen canvas, audio, WebGL of processorkernen: die kunnen in incognito veranderen.
export const getSignals = () => ({
    screen: [window.screen.width, window.screen.height],
    depth: window.screen.colorDepth,
    touch: navigator.maxTouchPoints || 0,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
});
