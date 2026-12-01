const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const realFetch = global.fetch;
afterEach(() => { global.fetch = realFetch; });
const load = () => import('../src/Service/ApiService.js');

test('een afgebroken of ongeldig antwoord geeft een fout en geen leeg resultaat', async () => {
    const { request } = await load();
    for (const problem of [new TypeError('verbinding verbroken'), new SyntaxError('geen JSON')]) {
        global.fetch = async () => ({ ok: true, json: async () => { throw problem; } });
        await assert.rejects(request('vote'), /Geen verbinding/);
    }
});

test('een 403 van bijvoorbeeld een firewall betekent niet dat stemmen gesloten is', async () => {
    const { request } = await load();
    global.fetch = async () => new Response('Geblokkeerd', { status: 403 });
    await assert.rejects(request('vote'), (error) => error.status === 403 && !error.closed);
    global.fetch = async () => Response.json({ error: 'Gesloten', closed: true }, { status: 403 });
    await assert.rejects(request('vote'), (error) => error.closed === true && error.message === 'Gesloten');
});

test('een geannuleerde zoekopdracht blijft geannuleerd als het antwoord nog binnenkomt', async () => {
    const { request } = await load();
    const controller = new AbortController();
    global.fetch = async (url, { signal }) => ({
        ok: true,
        json: () => new Promise((resolve, reject) => {
            signal.addEventListener('abort', () => reject(new DOMException('Afgebroken', 'AbortError')));
            controller.abort();
        }),
    });
    await assert.rejects(request('search', { signal: controller.signal }), { name: 'AbortError' });
});
