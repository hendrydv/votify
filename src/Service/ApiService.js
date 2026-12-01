const TIMEOUT = 30000;

export const request = async (path, { body, signal, ...options } = {}) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    const timer = setTimeout(abort, TIMEOUT);
    signal?.addEventListener('abort', abort);

    let response;
    let data;
    try {
        response = await fetch(`/api/${path}`, {
            ...options,
            signal: controller.signal,
            ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
        });
        data = await response.json().catch((error) => {
            // Een onvolledig antwoord mag nooit als leeg resultaat doorgaan.
            if (response.ok || error.name === 'AbortError') throw error;
            return {};
        });
    } catch (error) {
        if (signal?.aborted) throw error;
        if (controller.signal.aborted) throw new Error('Dit duurt te lang. Probeer het opnieuw.');
        throw new Error('Geen verbinding. Controleer je internet en probeer het opnieuw.');
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
    }

    if (!response.ok) {
        const error = new Error(data.error || 'Er ging iets mis. Probeer het opnieuw.');
        error.status = response.status;
        error.closed = data.closed === true;
        throw error;
    }
    return data;
};
