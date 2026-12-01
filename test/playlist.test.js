const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const createHandlers = require('../server/handlers');
const createPlaylistApi = require('../server/spotify-playlist');
const createMemoryStore = require('./memory-store');

const ROOT = 'editions/2026';
const PLAYLIST_ID = 'P'.repeat(22);
const trackId = (n) => String(n).padStart(22, '0');
const DAY = 24 * 3600e3;

let store, clock, api, created, fail, adminCookie;

async function call(name, { method = 'POST', body, cookie, url = '/' } = {}) {
    if (!api[name]) return { status: 501, headers: {}, body: {} };
    const out = { headers: {} };
    await api[name]({ method, url, body, headers: { 'content-type': 'application/json', host: 'example.test', cookie } }, {
        set statusCode(value) { out.status = value; },
        setHeader: (key, value) => { out.headers[key.toLowerCase()] = value; },
        end: (text) => { out.body = JSON.parse(text); },
    });
    out.cookie = out.headers['set-cookie']?.split(';')[0];
    return out;
}

const admin = (body) => call('admin', { cookie: adminCookie, body });
const invite = async (extra) => (await admin({ action: 'createInvite', ...extra })).body.inviteToken;
const info = (token) => call('playlist', { body: { token } });
const start = (token) => call('playlist', { body: { token, action: 'start' } });
const stateOf = (response) => new URL(response.body.url).searchParams.get('state');
const callback = (query, cookie) => call('callback', { method: 'GET', cookie, url: `/api/callback?${new URLSearchParams(query)}` });
const accept = async (token) => {
    const started = await start(token);
    return callback({ code: 'code', state: stateOf(started) }, started.cookie);
};

beforeEach(async () => {
    store = createMemoryStore();
    clock = Date.parse('2026-12-28T12:00:00+01:00');
    created = [];
    fail = null;
    const password = randomUUID();
    api = createHandlers({
        store, now: () => clock, searchTracks: async () => [], getIp: () => '1.2.3.4',
        getOrigin: (req) => `https://${req.headers.host}`,
        env: { APP_SECRET: 's'.repeat(40), ADMIN_PASSWORD: password, EDITION: '2026', VOTING_CLOSES_AT: '2026-12-27T23:59:00+01:00' },
        playlistApi: {
            authorizeUrl: ({ redirectUri, state }) => `https://spotify.test/authorize?${new URLSearchParams({ redirect_uri: redirectUri, state })}`,
            create: async (options) => {
                created.push(options);
                if (fail) throw fail;
                return { id: PLAYLIST_ID, hasCover: true };
            },
        },
    });
    adminCookie = (await call('login', { body: { password } })).cookie;
    await store.update(ROOT, {
        toplist: {
            revision: 'r1', createdAt: 1, updatedAt: 1,
            entries: Array.from({ length: 120 }, (_, i) => ({ song: { id: trackId(i), name: `N${i}`, artists: ['A'] }, count: 1 })),
        },
    });
});

test('alleen een beheerder met een toplijst kan een link maken', async () => {
    assert.equal((await call('admin', { body: { action: 'createInvite' } })).status, 401);
    await store.update(ROOT, { toplist: null });
    assert.equal((await admin({ action: 'createInvite' })).status, 400);
});

test('de link staat alleen als hash in de database en het dashboard toont de hash niet', async () => {
    const result = await admin({ action: 'createInvite' });
    const token = result.body.inviteToken;
    assert.match(token, /^[\w-]{43}$/);
    assert.ok(!JSON.stringify(await store.get(ROOT)).includes(token));
    const { inviteHash } = await store.get(`${ROOT}/playlist`);
    assert.ok(!JSON.stringify(result.body).includes(inviteHash));
    const state = await call('admin', { method: 'GET', cookie: adminCookie });
    assert.equal(state.body.playlist.status, 'invited');
    assert.equal(state.body.inviteToken, undefined);
});

test('de vriend ziet wat er wordt gemaakt, maar niet de uitslag', async () => {
    const result = await info(await invite());
    assert.deepEqual([result.status, result.body.name, result.body.count], [200, 'Caravan Top 100 2026', 100]);
    assert.ok(!JSON.stringify(result.body).includes(trackId(0)));
});

test('een onjuiste, vervangen of verlopen link werkt niet', async () => {
    for (const token of [undefined, {}, '', 'x'.repeat(43)]) assert.equal((await info(token)).status, 404);
    const first = await invite();
    const second = await invite();
    assert.equal((await start(first)).status, 404);
    assert.equal((await start(second)).status, 200);
    clock += 7 * DAY;
    assert.equal((await start(second)).status, 404);
});

test('na toestemming komen de eerste 100 nummers op volgorde in één playlist', async () => {
    const token = await invite();
    const started = await start(token);
    assert.match(started.headers['set-cookie'], /HttpOnly.*Secure.*SameSite=Lax/);
    const result = await callback({ code: 'abc', state: stateOf(started) }, started.cookie);
    assert.deepEqual([result.status, result.headers.location], [303, `/playlist#${token}`]);
    assert.equal(created.length, 1);
    assert.equal(created[0].code, 'abc');
    assert.equal(created[0].redirectUri, 'https://example.test/api/callback');
    assert.deepEqual(created[0].trackIds, Array.from({ length: 100 }, (_, i) => trackId(i)));
    assert.match(result.headers['set-cookie'], /Max-Age=0/);

    const done = await info(token);
    assert.deepEqual([done.body.status, done.body.url], ['done', `https://open.spotify.com/playlist/${PLAYLIST_ID}`]);
    assert.ok(!JSON.stringify(await store.get(ROOT)).includes('abc'));
});

test('een gebruikte link maakt geen tweede playlist, en een nieuwe link vraagt om bevestiging', async () => {
    const token = await invite();
    const started = await start(token);
    await callback({ code: 'a', state: stateOf(started) }, started.cookie);
    await callback({ code: 'a', state: stateOf(started) }, started.cookie);
    assert.equal((await start(token)).status, 409);
    assert.equal(created.length, 1);
    assert.equal((await admin({ action: 'createInvite' })).status, 409);
    assert.ok(await invite({ replace: true }));
});

test('twee gelijktijdige bevestigingen maken maar één playlist', async () => {
    const token = await invite();
    const [a, b] = [await start(token), await start(token)];
    await Promise.all([a, b].map((s) => callback({ code: 'a', state: stateOf(s) }, s.cookie)));
    assert.equal(created.length, 1);
});

test('zonder de juiste cookie en state gebeurt er niets', async () => {
    const token = await invite();
    const started = await start(token);
    const state = stateOf(started);
    const attempts = [
        [{ code: 'a', state }, undefined],
        [{ code: 'a', state: 'fout' }, started.cookie],
        [{ code: 'a' }, started.cookie],
        [{ state }, started.cookie],
        [{ code: 'a', state: '' }, 'spotify=.'],
    ];
    for (const [query, cookie] of attempts) {
        const result = await callback(query, cookie);
        assert.equal(result.status, 303);
        assert.match(result.headers.location, /^\/playlist\?melding=/);
    }
    assert.equal(created.length, 0);
});

test('na weigeren of een storing kan de vriend het opnieuw proberen', async () => {
    const token = await invite();
    const started = await start(token);
    const denied = await callback({ error: 'access_denied', state: stateOf(started) }, started.cookie);
    assert.equal(denied.headers.location, `/playlist?melding=geweigerd#${token}`);

    const { error } = console;
    console.error = () => {};
    fail = Object.assign(new Error('geen toegang'), { status: 403 });
    assert.equal((await accept(token)).headers.location, `/playlist?melding=geen-toegang#${token}`);
    fail = new Error('storing');
    assert.equal((await accept(token)).headers.location, `/playlist?melding=storing#${token}`);
    console.error = error;
    fail = null;
    assert.equal((await accept(token)).headers.location, `/playlist#${token}`);
    assert.equal((await info(token)).body.status, 'done');
});

test('een afgebroken poging blokkeert de link niet voor altijd', async () => {
    const token = await invite();
    const current = await store.get(`${ROOT}/playlist`);
    await store.update(ROOT, { playlist: { ...current, status: 'creating', claimId: 'oud', claimedAt: clock } });
    assert.equal((await start(token)).status, 409);
    assert.equal((await admin({ action: 'createInvite' })).status, 409);
    clock += 61e3;
    assert.equal((await start(token)).status, 200);
});

const okJson = (body) => ({ ok: true, status: 200, json: async () => body });

test('Spotify: vraagt alleen de nodige rechten en laat altijd om toestemming vragen', () => {
    const spotify = createPlaylistApi({ env: { SPOTIFY_CLIENT_ID: 'id' } });
    const url = new URL(spotify.authorizeUrl({ redirectUri: 'https://x.test/api/callback', state: 's' }));
    assert.equal(url.origin + url.pathname, 'https://accounts.spotify.com/authorize');
    assert.deepEqual(Object.fromEntries(url.searchParams), {
        client_id: 'id', response_type: 'code', redirect_uri: 'https://x.test/api/callback',
        scope: 'playlist-modify-public ugc-image-upload', state: 's', show_dialog: 'true',
    });
});

test('Spotify: maakt een playlist, voegt nummers toe en uploadt een geldige afbeelding', async () => {
    const calls = [];
    const spotify = createPlaylistApi({
        env: { SPOTIFY_CLIENT_ID: 'id', SPOTIFY_CLIENT_SECRET: 'geheim' },
        fetch: async (url, options) => {
            calls.push({ url, ...options });
            if (url.endsWith('/api/token')) return okJson({ access_token: 'toegang' });
            return okJson(url.endsWith('/me/playlists') ? { id: PLAYLIST_ID } : {});
        },
    });
    const result = await spotify.create({
        code: 'c', redirectUri: 'https://x.test/api/callback', name: 'Naam', description: 'Tekst', trackIds: [trackId(1), trackId(2)],
    });
    assert.deepEqual(result, { id: PLAYLIST_ID, hasCover: true });
    assert.deepEqual(calls.map((c) => `${c.method} ${c.url.replace('https://api.spotify.com/v1', '')}`), [
        'POST https://accounts.spotify.com/api/token', 'POST /me/playlists',
        `POST /playlists/${PLAYLIST_ID}/items`, `PUT /playlists/${PLAYLIST_ID}/images`,
    ]);
    assert.equal(calls[0].body.get('grant_type'), 'authorization_code');
    assert.deepEqual(JSON.parse(calls[1].body), { name: 'Naam', description: 'Tekst', public: true });
    assert.deepEqual(JSON.parse(calls[2].body), { uris: [`spotify:track:${trackId(1)}`, `spotify:track:${trackId(2)}`] });
    assert.equal(calls[3].headers['Content-Type'], 'image/jpeg');
    assert.ok(calls[3].body.length <= 256 * 1024);
    assert.equal(Buffer.from(calls[3].body, 'base64').subarray(0, 3).toString('hex'), 'ffd8ff');
});

test('Spotify: een mislukte afbeelding laat de playlist staan, een andere fout geeft de status door', async () => {
    const withFailure = (part) => createPlaylistApi({
        env: {},
        fetch: async (url) => {
            if (url.includes(part)) return { ok: false, status: 403 };
            return okJson({ access_token: 'x', id: PLAYLIST_ID });
        },
    }).create({ code: 'c', redirectUri: 'r', name: 'n', description: 'd', trackIds: [trackId(1)] });
    assert.deepEqual(await withFailure('/images'), { id: PLAYLIST_ID, hasCover: false });
    await assert.rejects(withFailure('/me/playlists'), { status: 403 });
    await assert.rejects(withFailure('/items'), { status: 403 });
});
