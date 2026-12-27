const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const createHandlers = require('../server/handlers');
const createSearch = require('../server/spotify');
const createMemoryStore = require('./memory-store');

// Willekeurig, zodat er geen wachtwoorden in de code staan.
const PASSWORD = randomUUID();
const WRONG_PASSWORD = randomUUID();
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)';
const SIGNALS = { screen: [390, 844], depth: 24, touch: 5, timezone: 'Europe/Amsterdam' };
const ROOT = 'editions/test';
const trackId = (n) => String(n).padStart(22, '0');

let store, env, clock, api;

beforeEach(() => {
    store = createMemoryStore();
    clock = Date.parse('2026-12-10T12:00:00+01:00');
    env = {
        APP_SECRET: 's'.repeat(40), ADMIN_PASSWORD: PASSWORD,
        EDITION: 'test', VOTING_CLOSES_AT: '2026-12-27T23:59:00+01:00',
    };
    api = createHandlers({
        store, env, now: () => clock,
        getIp: (req) => req.headers['x-test-ip'],
        // De zoekterm is het aantal nummers.
        searchTracks: async (q) => Array.from({ length: Number(q) }, (_, i) => (
            { id: trackId(i), name: `Nummer ${i}`, artists: ['Artiest'], image: '' }
        )),
    });
});

async function call(name, { method = 'GET', body, cookie, ip = '1.2.3.4', ua = IPHONE, url = '/', type = 'application/json' } = {}) {
    const headers = { 'content-type': type, 'user-agent': ua, cookie };
    if (ip) headers['x-test-ip'] = ip;
    const out = { headers: {} };
    await api[name]({ method, url, body, headers }, {
        set statusCode(value) { out.status = value; },
        setHeader: (key, value) => { out.headers[key.toLowerCase()] = value; },
        end: (text) => { out.body = JSON.parse(text); },
    });
    out.cookie = out.headers['set-cookie']?.split(';')[0];
    return out;
}

const songs = async (count = 2) => (await call('search', { url: `/api/search?q=${String(count).padStart(2, '0')}` })).body.songs;
const vote = async (options = {}) => call('vote', {
    method: 'PUT', ...options,
    body: { songs: options.songs ?? await songs(), signals: 'signals' in options ? options.signals : SIGNALS },
});
const votes = async () => Object.values(await store.get(`${ROOT}/votes`) ?? {});
const statuses = async () => (await votes()).map((v) => v.status).sort();
const login = async () => (await call('login', { method: 'POST', body: { password: PASSWORD } })).cookie;
const admin = (cookie, body) => call('admin', { method: 'POST', cookie, body });
const createToplist = async (cookie) => {
    const { toplist, votes: all } = (await call('admin', { cookie })).body;
    const pending = all.filter((v) => v.status === 'pending').length;
    return admin(cookie, { action: 'createToplist', revision: toplist?.revision ?? null, pending });
};

test('zoeken weigert een te korte zoekterm', async () => {
    assert.equal((await call('search', { url: '/api/search?q=1' })).status, 400);
});

test('een stemmer krijgt een afgeschermde cookie en de opgeslagen lijst terug', async () => {
    const first = await call('vote');
    assert.equal(first.status, 200);
    assert.deepEqual(first.body.songs, []);
    assert.match(first.headers['set-cookie'], /HttpOnly.*Secure.*SameSite=Lax/);
    await vote({ cookie: first.cookie });
    assert.equal((await call('vote', { cookie: first.cookie })).body.songs.length, 2);
    assert.deepEqual((await call('vote')).body.songs, [], 'zelfde apparaat zonder cookie ziet geen lijst van een ander');
});

test('de database bevat de cookiewaarde, het IP-adres en losse kenmerken niet', async () => {
    const { cookie } = await call('vote');
    await vote({ cookie });
    const stored = JSON.stringify(await store.get(ROOT));
    for (const secret of [cookie.split('=')[1], '1.2.3.4', 'Europe/Amsterdam']) {
        assert.ok(!stored.includes(secret));
    }
    assert.deepEqual(await statuses(), ['counted']);
});

test('alleen 1 tot 10 verschillende, ongewijzigde nummers zijn geldig', async () => {
    const [song] = await songs(1);
    for (const invalid of [[], await songs(11), [song, song], [{ ...song, name: 'Aangepast' }], [{ ...song, sig: undefined }], [null], 'x']) {
        assert.equal((await vote({ songs: invalid })).status, 400);
    }
    assert.equal((await vote({ songs: await songs(10) })).status, 200);
});

test('een verzoek dat geen JSON is of te groot is, wordt geweigerd', async () => {
    assert.equal((await vote({ type: 'text/plain' })).status, 415);
    assert.equal((await call('vote', { method: 'PUT', body: { songs: 'x'.repeat(40000) } })).status, 413);
});

test('incognito op hetzelfde apparaat en netwerk moet eerst gecontroleerd worden', async () => {
    assert.equal((await vote()).status, 200);
    assert.equal((await vote({ signals: { ...SIGNALS, screen: [844, 390] } })).status, 200);
    assert.deepEqual(await statuses(), ['counted', 'pending']);
    assert.equal((await votes()).find((v) => v.status === 'pending').reason, 'match');
});

test('twee gelijktijdige stemmen kunnen niet allebei de eerste zijn', async () => {
    await songs();
    await Promise.all([vote(), vote()]);
    assert.deepEqual(await statuses(), ['counted', 'pending']);
});

test('een ander netwerk of ander apparaat telt direct mee', async () => {
    await vote();
    await vote({ ip: '1.2.3.5' });
    await vote({ signals: { ...SIGNALS, screen: [412, 915] } });
    assert.deepEqual(await statuses(), ['counted', 'counted', 'counted']);
});

test('IPv6-adressen binnen dezelfde /64 tellen als één netwerk', async () => {
    await vote({ ip: '2a02:a45:1:2::1' });
    await vote({ ip: '2a02:a45:1:2:ffff:1:2:3' });
    await vote({ ip: '2a02:a45:1:3::1' });
    assert.deepEqual(await statuses(), ['counted', 'counted', 'pending']);
});

test('ontbrekende kenmerken of een ontbrekend IP-adres moeten gecontroleerd worden', async () => {
    await vote({ signals: undefined });
    await vote({ signals: { ...SIGNALS, depth: 'x' } });
    await vote({ ip: null });
    assert.deepEqual(await statuses(), ['pending', 'pending', 'pending']);
});

test('na 15 nieuwe stemmen per uur vanaf één IP-adres volgt controle, geen weigering', async () => {
    for (let i = 0; i < 16; i++) {
        assert.equal((await vote({ ua: 'Android', signals: { ...SIGNALS, screen: [400 + i, 900] } })).status, 200);
    }
    assert.equal((await statuses()).filter((s) => s === 'pending').length, 1);
    clock += 3600e3;
    await vote({ ua: 'Android', signals: { ...SIGNALS, screen: [500, 900] } });
    assert.equal((await statuses()).filter((s) => s === 'pending').length, 1);
});

test('een lijst aanpassen behoudt de status, ook vanaf een ander netwerk', async () => {
    const { cookie } = await vote();
    const second = await vote();
    await vote({ cookie, songs: await songs(5), ip: '9.9.9.9' });
    await vote({ cookie: second.cookie, songs: await songs(4), ip: '8.8.8.8' });
    const all = await votes();
    assert.equal(all.length, 2);
    assert.equal(all.find((v) => v.status === 'counted').songs.length, 5);
    assert.equal(all.find((v) => v.status === 'pending').songs.length, 4);
});

test('na sluiting, of zonder geldige sluittijd, kan niemand stemmen', async () => {
    env.VOTING_CLOSES_AT = 'ongeldig';
    assert.equal((await vote()).status, 403);
    env.VOTING_CLOSES_AT = '2026-12-01T00:00:00+01:00';
    assert.equal((await vote()).status, 403);
    assert.equal((await call('vote')).body.closed, true);
});

test('ontbrekende serverinstellingen geven een fout zonder details', async () => {
    delete env.APP_SECRET;
    const { error } = console;
    console.error = () => {};
    const result = await call('vote');
    console.error = error;
    assert.equal(result.status, 500);
    assert.ok(!JSON.stringify(result.body).includes('APP_SECRET'));
});

test('beheer is afgeschermd, en de login verloopt en werkt niet met een vervalste cookie', async () => {
    assert.equal((await call('admin')).status, 401);
    assert.equal((await admin(undefined, { action: 'createToplist' })).status, 401);
    assert.equal((await call('admin', { cookie: `admin=${clock + 1e6}.${'0'.repeat(64)}` })).status, 401);
    assert.equal((await call('login', { method: 'POST', body: { password: WRONG_PASSWORD } })).status, 401);
    const cookie = await login();
    assert.equal((await call('admin', { cookie })).status, 200);
    clock += 13 * 3600e3;
    assert.equal((await call('admin', { cookie })).status, 401);
});

test('na 10 inlogpogingen per uur is ook het juiste wachtwoord even geblokkeerd', async () => {
    for (let i = 0; i < 10; i++) await call('login', { method: 'POST', body: { password: WRONG_PASSWORD } });
    assert.equal((await call('login', { method: 'POST', body: { password: PASSWORD } })).status, 429);
});

test('een kort beheerwachtwoord werkt, maar alleen als het klopt', async () => {
    env.ADMIN_PASSWORD = randomUUID().slice(0, 4);
    assert.equal((await call('login', { method: 'POST', body: { password: WRONG_PASSWORD } })).status, 401);
    const { status, cookie } = await call('login', { method: 'POST', body: { password: env.ADMIN_PASSWORD } });
    assert.equal(status, 200);
    assert.equal((await call('admin', { cookie })).status, 200);
});

test('een leeg beheerwachtwoord geeft nooit toegang', async () => {
    env.ADMIN_PASSWORD = '';
    const { error } = console;
    console.error = () => {};
    const result = await call('login', { method: 'POST', body: { password: '' } });
    console.error = error;
    assert.equal(result.status, 500);
    assert.equal(result.cookie, undefined);
});

test('de beheerder kan elke stem afwijzen en dat terugdraaien; hashes blijven op de server', async () => {
    await vote();
    const cookie = await login();
    const state = await call('admin', { cookie });
    const [{ id }] = state.body.votes;
    assert.ok(!JSON.stringify(state.body).includes('signalHash'));
    assert.equal((await admin(cookie, { action: 'setStatus', ids: [id], status: 'rejected' })).status, 200);
    assert.deepEqual(await statuses(), ['rejected']);
    await admin(cookie, { action: 'setStatus', ids: [id], status: 'counted' });
    assert.deepEqual(await statuses(), ['counted']);
    assert.equal((await admin(cookie, { action: 'setStatus', ids: ['bestaat-niet'], status: 'counted' })).status, 400);
    assert.equal((await admin(cookie, { action: 'setStatus', ids: [id], status: 'onzin' })).status, 400);
    assert.equal((await votes()).length, 1);
});

test('de toplijst telt alleen meegetelde stemmen en meldt wanneer hij verouderd is', async () => {
    await vote({ songs: await songs(2) });
    await vote({ songs: await songs(1), ip: '5.5.5.5' });
    await vote({ songs: await songs(3) });
    const cookie = await login();
    const made = await createToplist(cookie);
    assert.deepEqual(made.body.toplist.entries.map((e) => [e.song.id, e.count]), [[trackId(0), 2], [trackId(1), 1]]);
    assert.equal(made.body.stale, false);
    const { id } = made.body.votes.find((v) => v.status === 'pending');
    assert.equal((await admin(cookie, { action: 'setStatus', ids: [id], status: 'counted' })).body.stale, true);
});

test('versies van hetzelfde nummer tellen samen, met één stem per persoon en zonder covers', async () => {
    const song = (n, name, artist = 'Artiest') => ({ id: trackId(n), name, artists: [artist] });
    const lists = [
        [song(1, 'Zon en Maan (Album Ferzje) [feat. Iemand]')],
        [song(2, 'Zon En Maan'), song(3, 'Zón en maan - Remix')],
        [song(2, 'Zon En Maan'), song(4, 'Zon en Maan', 'Ander')],
        [song(5, '(…)'), song(6, '???')],
        [song(7, 'Kristal der Heimat', 'Lucas en Gea Hulshof')],
        [song(7, 'Kristal der Heimat', 'Lucas en Gea Hulshof')],
        [song(8, 'Kristall der Heimat', 'Lucas en Gea')],
        [song(9, 'Zomeravond Deel 1'), song(10, 'Zomeravond Deel 2'), song(11, 'Laat me'), song(12, 'Laat je')],
    ];
    await store.update(ROOT, { votes: Object.fromEntries(lists.map((list, i) => [`v${i}`, { status: 'counted', songs: list }])) });
    const { toplist, stale } = (await createToplist(await login())).body;
    assert.deepEqual(toplist.entries.map((e) => [e.song.id, e.count]), [
        [trackId(2), 3], [trackId(7), 3], [trackId(4), 1], [trackId(5), 1], [trackId(6), 1],
        [trackId(9), 1], [trackId(10), 1], [trackId(11), 1], [trackId(12), 1],
    ]);
    assert.equal(stale, false);
});

test('een aangepaste volgorde wordt alleen opgeslagen als de toplijst klopt', async () => {
    await vote();
    const cookie = await login();
    const { revision } = (await createToplist(cookie)).body.toplist;
    const save = (order, version = revision) => admin(cookie, { action: 'saveToplist', order, revision: version });
    assert.equal((await save([trackId(1)])).status, 400);
    assert.equal((await save([trackId(1), trackId(1)])).status, 400);
    assert.equal((await save([trackId(1), trackId(0)], 'oud')).status, 409);
    assert.equal((await save([trackId(1), trackId(0)])).body.toplist.entries[0].song.id, trackId(1));
    assert.equal((await save([trackId(0), trackId(1)])).status, 409, 'een tweede tabblad overschrijft de nieuwe volgorde niet');
});

test('controlegegevens verwijderen kan alleen na een geldige sluittijd en behoudt de stemmen', async () => {
    await vote();
    await vote();
    const cookie = await login();
    await createToplist(cookie);
    assert.equal((await admin(cookie, { action: 'cleanup' })).status, 400);
    env.VOTING_CLOSES_AT = '';
    assert.equal((await admin(cookie, { action: 'cleanup' })).status, 400);
    env.VOTING_CLOSES_AT = '2026-12-01T00:00:00+01:00';
    assert.equal((await admin(cookie, { action: 'cleanup' })).status, 200);
    assert.equal(await store.get(`${ROOT}/signals`), null);
    assert.equal(await store.get(`${ROOT}/limits`), null);
    for (const saved of await votes()) {
        assert.deepEqual([saved.signalHash, saved.matchedWith, saved.reason], [undefined, undefined, undefined]);
    }
    assert.deepEqual(await statuses(), ['counted', 'pending']);
    assert.ok(await store.get(`${ROOT}/toplist`));
});

test('controlegegevens verwijderen wacht tot lopende stemmen klaar zijn', async () => {
    const cookie = await login();
    env.VOTING_CLOSES_AT = new Date(clock - 30e3).toISOString();
    assert.equal((await admin(cookie, { action: 'cleanup' })).status, 400);
    clock += 60e3;
    assert.equal((await admin(cookie, { action: 'cleanup' })).status, 200);
});

// Zie screenSizeForFingerprintingProtections in WebKit.
for (const [name, normal, inPrivate] of [
    ['iPhone SE', [375, 667], [375, 667]],
    ['iPhone met 375 x 812', [375, 812], [375, 667]],
    ['iPhone met 393 x 852', [393, 852], [414, 896]],
    ['iPhone met 402 x 874', [402, 874], [414, 896]],
    ['iPhone met 430 x 932', [430, 932], [414, 896]],
    ['iPhone met oudere Safari (venstermaat)', [393, 852], [393, 660]],
]) {
    test(`Safari privé wordt herkend: ${name}`, async () => {
        await vote({ signals: { ...SIGNALS, screen: normal } });
        await vote({ signals: { ...SIGNALS, screen: inPrivate } });
        assert.deepEqual(await statuses(), ['counted', 'pending']);
    });
}

test('Safari privé op iPad en Mac wordt herkend als alleen de schermmaat verandert', async () => {
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)';
    for (const [touch, ip] of [[5, '2.2.2.2'], [0, '3.3.3.3']]) {
        await vote({ ip, ua: mac, signals: { ...SIGNALS, touch, screen: [1440, 900] } });
        await vote({ ip, ua: mac, signals: { ...SIGNALS, touch, screen: [1200, 700] } });
    }
    assert.deepEqual(await statuses(), ['counted', 'counted', 'pending', 'pending']);
});

test('een andere browserversie of afgerond aantal aanraakpunten verandert het apparaat niet', async () => {
    const android = 'Mozilla/5.0 (Linux; Android 16) Chrome/';
    await vote({ ua: `${android}140`, signals: { ...SIGNALS, touch: 10 } });
    await vote({ ua: `${android}141`, signals: SIGNALS });
    assert.deepEqual(await statuses(), ['counted', 'pending']);
});

test('een afgewezen stem blijft afgewezen als de stemmer de lijst aanpast', async () => {
    const { cookie } = await vote();
    const adminCookie = await login();
    const [{ id }] = (await call('admin', { cookie: adminCookie })).body.votes;
    await admin(adminCookie, { action: 'setStatus', ids: [id], status: 'rejected' });
    await vote({ cookie, songs: await songs(3) });
    const [saved] = await votes();
    assert.deepEqual([saved.status, saved.songs.length], ['rejected', 3]);
});

test('een trage eerste stem maakt een besluit van de beheerder niet ongedaan', async () => {
    const { cookie } = await call('vote');
    const list = await songs();
    const { transaction } = store;
    let release;
    let reached;
    const paused = new Promise((resolve) => { reached = resolve; });
    store.transaction = async (path, change) => {
        if (path.includes('/signals/') && !release) {
            await new Promise((resolve) => { release = resolve; reached(); });
        }
        return transaction(path, change);
    };
    const slow = vote({ cookie, songs: list });
    await paused;
    await vote({ cookie, songs: list });
    const adminCookie = await login();
    const [{ id }] = (await call('admin', { cookie: adminCookie })).body.votes;
    await admin(adminCookie, { action: 'setStatus', ids: [id], status: 'rejected' });
    release();
    await slow;
    assert.deepEqual(await statuses(), ['rejected']);
});

test('bij een overeenkomst krijgt de stemmer alleen de eigen lijst terug en wordt niets gevoeligs gelogd', async () => {
    const logs = [];
    const original = { log: console.log, error: console.error };
    Object.assign(console, { log: (...args) => logs.push(...args), error: (...args) => logs.push(...args) });
    await vote({ songs: await songs(4) });
    const second = await vote({ songs: await songs(1) });
    Object.assign(console, original);
    assert.equal(second.body.songs.length, 1);
    assert.ok(!JSON.stringify(logs).includes('1.2.3.4'));
    assert.ok(!JSON.stringify(logs).includes('Europe/Amsterdam'));
});

test('op het exacte sluitmoment is stemmen dicht, en een tijd zonder tijdzone is ongeldig', async () => {
    env.VOTING_CLOSES_AT = new Date(clock).toISOString();
    assert.equal((await vote()).status, 403);
    env.VOTING_CLOSES_AT = '2026-12-27T23:59:00';
    assert.equal((await vote()).status, 403);
});

test('beheer kan veel stemmen tegelijk wijzigen en krijgt geen overbodige gegevens van nummers', async () => {
    await vote();
    const result = await call('login', { method: 'POST', body: { password: PASSWORD } });
    assert.match(result.headers['set-cookie'], /HttpOnly.*Secure.*SameSite=Strict/);
    const [source] = await votes();
    const many = Object.fromEntries(Array.from({ length: 800 }, (_, i) => [String(i).padStart(64, '0'), source]));
    await store.update(`${ROOT}/votes`, many);
    const changed = await admin(result.cookie, { action: 'setStatus', ids: Object.keys(many), status: 'rejected' });
    assert.equal(changed.status, 200);
    assert.deepEqual(Object.keys(changed.body.votes[0].songs[0]).sort(), ['artists', 'id', 'name']);
    const made = await createToplist(result.cookie);
    assert.deepEqual(Object.keys(made.body.toplist.entries[0].song).sort(), ['artists', 'id', 'name']);
    assert.equal((await admin(result.cookie, { action: { toString: 1 } })).status, 400);
});

test('een vreemde URL geeft een gewone foutmelding', async () => {
    assert.equal((await call('search', { url: '//' })).status, 400);
});

test('Spotify: gelijktijdige zoekopdrachten delen één token en na een 429 volgt een pauze', async () => {
    let clockMs = 0;
    let tokens = 0;
    let searches = 0;
    let limited = false;
    const search = createSearch({
        env: {},
        now: () => clockMs,
        fetch: async (url) => {
            if (url.includes('/api/token')) {
                tokens += 1;
                return { ok: true, json: async () => ({ access_token: 'token', expires_in: 3600 }) };
            }
            searches += 1;
            if (limited) return { ok: false, status: 429, headers: new Headers({ 'retry-after': '20' }) };
            return { ok: true, json: async () => ({ tracks: { items: [] } }) };
        },
    });
    await Promise.all(Array.from({ length: 20 }, () => search('a')));
    assert.equal(tokens, 1);
    limited = true;
    await assert.rejects(search('a'));
    limited = false;
    const before = searches;
    await assert.rejects(search('a'));
    assert.equal(searches, before);
    clockMs += 21e3;
    assert.deepEqual(await search('a'), []);
});

test('Spotify: token wordt hergebruikt en alleen de benodigde velden gaan door', async () => {
    const urls = [];
    const search = createSearch({
        env: { SPOTIFY_CLIENT_ID: 'id', SPOTIFY_CLIENT_SECRET: 'secret' },
        fetch: async (url) => {
            urls.push(String(url));
            return { ok: true, json: async () => (String(url).includes('/api/token')
                ? { access_token: 'token', expires_in: 3600 }
                : { tracks: { items: [{ id: trackId(1), name: 'Lied', artists: [{ name: 'A' }], album: { images: [{ url: 'groot' }, { url: 'klein' }] }, popularity: 3 }] } }) };
        },
    });
    assert.deepEqual(await search('a&b'), [{ id: trackId(1), name: 'Lied', artists: ['A'], image: 'klein' }]);
    await search('b');
    assert.equal(urls.filter((url) => url.includes('/api/token')).length, 1);
    assert.ok(urls[1].includes('q=a%26b'));
});

test('een toplijst maken met verouderde gegevens geeft een conflict en behoudt de volgorde', async () => {
    await vote();
    const cookie = await login();
    const { revision } = (await createToplist(cookie)).body.toplist;
    await admin(cookie, { action: 'saveToplist', order: [trackId(1), trackId(0)], revision });
    assert.equal((await admin(cookie, { action: 'createToplist', revision: null, pending: 0 })).status, 409);
    assert.equal((await admin(cookie, { action: 'createToplist', revision, pending: 0 })).status, 409);
    const current = (await call('admin', { cookie })).body.toplist;
    assert.equal(current.entries[0].song.id, trackId(1));
    await vote();
    assert.equal((await admin(cookie, { action: 'createToplist', revision: current.revision, pending: 0 })).status, 409);
});

test('alleen het antwoord dat stemmen gesloten is, heeft het kenmerk closed', async () => {
    env.VOTING_CLOSES_AT = '';
    assert.equal((await vote()).body.closed, true);
});
