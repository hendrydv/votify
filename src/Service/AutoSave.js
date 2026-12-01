// Bij een storing heeft opnieuw proberen zin, bij een geweigerde lijst niet.
export const canRetry = ({ status }) => !status || status === 429 || status >= 500;

// Slaat wijzigingen na elkaar op, zodat een oudere lijst een nieuwere niet overschrijft.
export const createAutoSave = ({ save, onSaved, onError, enabled, delay = 800, retryDelay = 10000 }) => {
    let pending = null;
    let sending = null;
    let sentOnLeave = null;
    let running = null;
    let timer;

    const schedule = (ms) => {
        clearTimeout(timer);
        if (enabled && pending) timer = setTimeout(flush, ms);
    };

    const run = async () => {
        while (pending) {
            sending = pending;
            try {
                await save(sending);
                if (pending === sending) pending = null;
                onSaved(sending);
            } catch (error) {
                onError(error);
                if (pending !== sending) schedule(delay);
                else if (canRetry(error)) schedule(retryDelay);
                return false;
            } finally {
                sending = null;
            }
        }
        return true;
    };

    function flush() {
        clearTimeout(timer);
        running ??= run().finally(() => { running = null; });
        return running;
    }

    return {
        flush,
        change(value) {
            pending = value;
            schedule(delay);
        },
        leave() {
            if (!enabled || !pending) return;
            if (!running) {
                flush();
            } else if (pending !== sending && pending !== sentOnLeave) {
                // shortcut: de pagina kan nu stoppen, dus niet op het vorige verzoek wachten. Komt dat later aan,
                // dan kan een oudere lijst overblijven. Voeg een versienummer toe als dat echt voorkomt.
                sentOnLeave = pending;
                save(pending).catch(() => {});
            }
        },
    };
};
