const crypto = require('node:crypto');
const net = require('node:net');

const MAX_SONGS = 10;
const MAX_BODY = 32 * 1024;
const MAX_ADMIN_BODY = 1024 * 1024;
const MAX_NEW_VOTES_PER_HOUR = 15;
const MAX_LOGINS_PER_HOUR = 10;
const HOUR = 3600e3;
// Langer dan maxDuration in vercel.json, zodat lopende stemmen klaar zijn.
const CLEANUP_DELAY = 60e3;
const VOTER_MAX_AGE = 365 * 24 * 3600;
const ADMIN_MAX_AGE = 12 * 3600;
const INVITE_MAX_AGE = 7 * 24 * HOUR;
const CONNECT_MAX_AGE = 10 * 60;
// Langer dan maxDuration in vercel.json: daarna is een poging zeker afgebroken.
const CREATE_TIMEOUT = 60e3;
const PLAYLIST_SIZE = 100;
const STATUSES = ['counted', 'pending', 'rejected'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

class HttpError extends Error {
    constructor(status, message, details) {
        super(message);
        this.status = status;
        this.details = details;
    }
}

const isInt = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

function readCookie(req, name) {
    const match = (req.headers.cookie || '').split(/;\s*/).find((part) => part.startsWith(`${name}=`));
    return match?.slice(name.length + 1);
}

async function readBody(req, maxBody = MAX_BODY) {
    if (!(req.headers['content-type'] || '').startsWith('application/json')) {
        throw new HttpError(415, 'Alleen JSON is toegestaan.');
    }
    if (Number(req.headers['content-length']) > maxBody) throw new HttpError(413, 'Het verzoek is te groot.');

    let body;
    try {
        // Vercel leest req.body pas bij gebruik en geeft bij ongeldige JSON een fout.
        body = req.body;
    } catch {
        throw new HttpError(400, 'Ongeldige invoer.');
    }
    if (!body || typeof body !== 'object') throw new HttpError(400, 'Ongeldige invoer.');
    if (Buffer.byteLength(JSON.stringify(body)) > maxBody) throw new HttpError(413, 'Het verzoek is te groot.');
    return body;
}

// IPv6-apparaten wisselen binnen hun /64 vaak van adres.
function networkOf(ip) {
    const address = (ip || '').replace(/^::ffff:(?=\d+\.)/i, '');
    if (net.isIPv4(address)) return address;
    if (!net.isIPv6(address)) return null;

    const [head, tail] = new URL(`http://[${address.split('%')[0]}]`).hostname.slice(1, -1).split('::');
    const start = head ? head.split(':') : [];
    const end = tail ? tail.split(':') : [];
    const groups = [...start, ...Array(8 - start.length - end.length).fill('0'), ...end];
    return groups.slice(0, 4).join(':');
}

function osOf(userAgent = '', touch) {
    if (/iPhone|iPad|iPod/.test(userAgent)) return 'ios';
    // Een iPad kan zich voordoen als Mac, maar een Mac heeft geen touchscreen.
    if (/Macintosh/.test(userAgent)) return touch > 1 ? 'ios' : 'mac';
    return ['Android', 'Windows', 'Linux', 'CrOS'].find((os) => userAgent.includes(os)) || 'other';
}

// Safari verandert de schermmaat in een privétabblad. iPhones krijgen dan een vaste breedte, dus delen
// we ze altijd zo in. Op iPad en Mac hangt de maat af van het venster en is die niet bruikbaar.
// Bron: screenSizeForFingerprintingProtections in WebKit.
function screenOf(screen, os, userAgent) {
    const sizes = [...screen].sort((a, b) => a - b);
    if (userAgent.includes('iPhone')) return [320, 375, 390].find((width) => sizes[0] <= width) || 414;
    return os === 'ios' || os === 'mac' ? null : sizes;
}

function deviceOf(signals, userAgent = '') {
    const { screen, depth, touch, timezone } = signals || {};
    const valid = Array.isArray(screen) && screen.length === 2 && screen.every((size) => isInt(size, 1, 20000))
        && isInt(depth, 1, 64) && isInt(touch, 0, 256)
        && typeof timezone === 'string' && /^[\w+\-/]{1,64}$/.test(timezone);
    if (!valid) return null;
    const os = osOf(userAgent, touch);
    // Firefox rondt het aantal aanraakpunten in een privévenster af.
    return JSON.stringify([screenOf(screen, os, userAgent), depth, Math.min(touch, 2), timezone, os]);
}

const forAdmin = ({ id, name, artists }) => ({ id, name, artists });

const normalize = (text) => (
    text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' en ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
);

// shortcut: '(Part 2)' en '- Deel 2' vallen ook weg, onderscheid die zodra er zulke nummers in de lijst staan.
const describeSong = ({ name, artists }) => ({
    title: normalize(name.split(/\s[-–]\s/)[0].replace(/\(.*?\)|\[.*?\]/g, '')) || normalize(name) || name,
    artist: (normalize(artists[0]) || artists[0]).split(' '),
});

// Eén letter verschil mag alleen in langere titels, en nooit in een cijfer ('Deel 1' en 'Deel 2').
function similarTitle(a, b) {
    if (a === b) return true;
    const shortest = Math.min(a.length, b.length);
    if (shortest < 10 || a.replace(/\D/g, '') !== b.replace(/\D/g, '')) return false;
    let start = 0;
    while (start < shortest && a[start] === b[start]) start += 1;
    let end = 0;
    while (end < shortest - start && a.at(-1 - end) === b.at(-1 - end)) end += 1;
    return Math.max(a.length, b.length) - start - end <= 1;
}

// 'Lucas en Gea' en 'Lucas en Gea Hulshof' zijn dezelfde artiest: de ene naam zit helemaal in de andere.
const similarArtist = (a, b) => a.every((word) => b.includes(word)) || b.every((word) => a.includes(word));

// Spotify heeft vaak meer versies van een nummer. Die tellen samen, met één stem per persoon.
function tally(votes) {
    const groups = [];
    Object.values(votes).filter((vote) => vote.status === 'counted').forEach((vote) => {
        vote.songs.forEach((song) => {
            const { title, artist } = describeSong(song);
            let group = groups.find((other) => similarTitle(title, other.title) && similarArtist(artist, other.artist));
            if (!group) groups.push(group = { title, artist, voters: new Set(), versions: new Map() });
            const version = group.versions.get(song.id) || { song, count: 0 };
            version.count += 1;
            group.versions.set(song.id, version);
            group.voters.add(vote);
        });
    });
    return groups.map(({ voters, versions }) => ({
        // De meest gekozen versie komt in de toplijst en de playlist.
        song: [...versions.values()].sort((a, b) => b.count - a.count)[0].song,
        count: voters.size,
    })).sort((a, b) => b.count - a.count);
}

function isStale(toplist, votes) {
    if (!toplist) return false;
    const signature = (entries) => entries.map(({ song, count }) => `${song.id}:${count}`).sort().join();
    return signature(toplist.entries || []) !== signature(tally(votes));
}

module.exports = function createHandlers({ store, searchTracks, playlistApi, env, getIp, getOrigin, now = Date.now, secure = true }) {
    const config = () => {
        if ((env.APP_SECRET || '').length < 32) throw new Error('APP_SECRET ontbreekt of is korter dan 32 tekens');
        if (!/^[a-z0-9-]+$/.test(env.EDITION || '')) throw new Error('EDITION ontbreekt of is ongeldig');
    };
    const hmac = (purpose, value) => (
        crypto.createHmac('sha256', env.APP_SECRET).update(`${purpose}\0${value}`).digest('hex')
    );
    const matches = (a, b) => crypto.timingSafeEqual(
        Buffer.from(hmac('compare', String(a))), Buffer.from(hmac('compare', String(b))),
    );
    const at = (path) => `editions/${env.EDITION}/${path}`;
    const root = () => `editions/${env.EDITION}`;
    // Zonder tijdzone zou het sluitmoment van de server afhangen.
    const closesAt = () => (/(Z|[+-]\d\d:\d\d)$/.test(env.VOTING_CLOSES_AT || '') ? Date.parse(env.VOTING_CLOSES_AT) : NaN);
    // Zonder geldige sluittijd blijft stemmen dicht.
    const isClosed = () => !(now() < closesAt());

    const setCookie = (res, name, value, maxAge, sameSite) => res.setHeader('Set-Cookie', [
        `${name}=${value}`, 'Path=/', `Max-Age=${maxAge}`, 'HttpOnly', secure && 'Secure', `SameSite=${sameSite}`,
    ].filter(Boolean).join('; '));

    const route = (methods) => async (req, res) => {
        let status = 200;
        let body;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        try {
            config();
            if (!Object.hasOwn(methods, req.method)) throw new HttpError(405, 'Deze methode is niet toegestaan.');
            body = await methods[req.method](req, res);
        } catch (error) {
            status = error instanceof HttpError ? error.status : 500;
            body = { error: status === 500 ? 'Er ging iets mis. Probeer het later opnieuw.' : error.message, ...error.details };
            if (status === 500) console.error(error.message);
        }
        if (body.redirect) {
            status = 303;
            res.setHeader('Location', body.redirect);
        }
        res.statusCode = status;
        res.end(JSON.stringify(body));
    };

    const signSong = ({ id, name, artists, image }) => hmac('song', JSON.stringify([id, name, artists, image]));

    const countAttempt = (kind, network) => store.transaction(
        at(`limits/${kind}/${Math.floor(now() / HOUR)}/${hmac('ip', network || 'onbekend')}`),
        (count) => (count || 0) + 1,
    );

    // De sleutel in de database is een hash, zodat die niet als cookie te gebruiken is.
    const getVoterId = (req, res) => {
        let cookie = readCookie(req, 'voter');
        if (!UUID.test(cookie || '')) {
            cookie = crypto.randomUUID();
            setCookie(res, 'voter', cookie, VOTER_MAX_AGE, 'Lax');
        }
        return hmac('voter', cookie);
    };

    const validSongs = (songs) => {
        if (!Array.isArray(songs) || songs.length < 1 || songs.length > MAX_SONGS) {
            throw new HttpError(400, `Kies 1 tot ${MAX_SONGS} nummers.`);
        }
        const clean = songs.map((song) => {
            if (!song || typeof song.sig !== 'string' || !matches(song.sig, signSong(song))) {
                throw new HttpError(400, 'Een van de nummers is ongeldig. Zoek het nummer opnieuw op.');
            }
            const { id, name, artists, image, sig } = song;
            return { id, name, artists, image, sig };
        });
        if (new Set(clean.map((song) => song.id)).size !== clean.length) {
            throw new HttpError(400, 'Je kunt elk nummer maar één keer kiezen.');
        }
        return clean;
    };

    const judge = async (voterId, signals, req) => {
        const network = networkOf(getIp(req));
        const device = deviceOf(signals, req.headers['user-agent']);
        const newVotes = await countAttempt('vote', network);
        if (!network || !device) return { status: 'pending', reason: 'signals' };

        const signalHash = hmac('signals', JSON.stringify([network, device]));
        const firstVoter = await store.transaction(at(`signals/${signalHash}`), (current) => current || voterId);
        if (firstVoter !== voterId) {
            return { status: 'pending', reason: 'match', matchedWith: firstVoter, signalHash };
        }
        if (newVotes > MAX_NEW_VOTES_PER_HOUR) return { status: 'pending', reason: 'limit', signalHash };
        return { status: 'counted', signalHash };
    };

    const requireAdmin = (req) => {
        const [expires, signature] = (readCookie(req, 'admin') || '').split('.');
        if (!signature || !matches(signature, hmac('admin', `${expires}\0${adminPassword()}`)) || !(now() < Number(expires))) {
            throw new HttpError(401, 'Log eerst in.');
        }
    };

    const adminPassword = () => {
        if (!env.ADMIN_PASSWORD) throw new Error('ADMIN_PASSWORD ontbreekt');
        return env.ADMIN_PASSWORD;
    };

    const playlistName = () => `Caravan Top 100 ${env.EDITION}`;
    const isCreating = (playlist) => playlist?.status === 'creating' && now() - playlist.claimedAt < CREATE_TIMEOUT;
    const isInvite = (playlist, token) => typeof token === 'string' && !!playlist?.inviteHash
        && matches(playlist.inviteHash, hmac('invite', token)) && now() < playlist.expiresAt;

    const findInvite = async (token) => {
        const playlist = await store.get(at('playlist'));
        if (!isInvite(playlist, token)) throw new HttpError(404, 'Deze link werkt niet meer. Vraag om een nieuwe link.');
        return playlist;
    };

    // Maakt de playlist en geeft een korte code voor de melding terug, of niets als alles is gelukt.
    const createPlaylist = async (token, code, redirectUri) => {
        const claimId = crypto.randomUUID();
        const finish = (changes) => store.transaction(at('playlist'), (current) => (
            current?.claimId === claimId ? { ...current, claimId: null, claimedAt: null, ...changes } : current
        ));
        // Met deze transactie kan maar één verzoek tegelijk de playlist maken.
        const claimed = await store.transaction(at('playlist'), (current) => (
            isInvite(current, token) && current.status !== 'done' && !isCreating(current)
                ? { ...current, status: 'creating', claimId, claimedAt: now() }
                : current
        ));
        if (claimed?.claimId !== claimId) return claimed?.status === 'done' ? undefined : 'bezig';

        let result;
        try {
            const toplist = await store.get(at('toplist'));
            result = await playlistApi.create({
                code,
                redirectUri,
                name: playlistName(),
                description: 'De Top 100 van de Caravan in Kollumersweach.',
                trackIds: toplist.entries.slice(0, PLAYLIST_SIZE).map(({ song }) => song.id),
            });
        } catch (error) {
            console.error(`Playlist maken mislukt: ${error.message}`);
            await finish({ status: 'invited' });
            return error.status === 403 ? 'geen-toegang' : 'storing';
        }
        await finish({
            status: 'done', hasCover: result.hasCover, url: `https://open.spotify.com/playlist/${result.id}`,
        });
        return undefined;
    };

    const adminState = async () => {
        const [votes, toplist, playlist] = await Promise.all([
            store.get(at('votes')), store.get(at('toplist')), store.get(at('playlist')),
        ]);
        return {
            closed: isClosed(),
            stale: isStale(toplist, votes || {}),
            toplist: toplist && {
                ...toplist,
                entries: (toplist.entries || []).map(({ song, count }) => ({ song: forAdmin(song), count })),
            },
            playlist: playlist && {
                status: playlist.status, expiresAt: playlist.expiresAt, url: playlist.url, hasCover: playlist.hasCover,
            },
            votes: Object.entries(votes || {}).map(([id, { signalHash, songs, ...vote }]) => (
                { id, ...vote, songs: songs.map(forAdmin) }
            )),
        };
    };

    const actions = {
        async setStatus({ ids, status }) {
            const votes = await store.get(at('votes')) || {};
            if (!STATUSES.includes(status) || !Array.isArray(ids) || !ids.length || !ids.every((id) => Object.hasOwn(votes, id))) {
                throw new HttpError(400, 'Deze stem of status bestaat niet.');
            }
            await store.update(at('votes'), Object.fromEntries(ids.map((id) => [`${id}/status`, status])));
        },
        async createToplist({ revision, pending }) {
            const conflict = () => new HttpError(409, 'Er is intussen iets gewijzigd. Controleer de gegevens en probeer het opnieuw.');
            const votes = await store.get(at('votes')) || {};
            if (Object.values(votes).filter((vote) => vote.status === 'pending').length !== pending) throw conflict();
            const next = { revision: crypto.randomUUID(), createdAt: now(), updatedAt: now(), entries: tally(votes) };
            const saved = await store.transaction(at('toplist'), (current) => (
                (current?.revision ?? null) === revision ? next : current
            ));
            if (saved?.revision !== next.revision) throw conflict();
        },
        async saveToplist({ order, revision }) {
            const conflict = () => new HttpError(409, 'De toplijst is intussen gewijzigd. Vernieuw het dashboard.');
            const toplist = await store.get(at('toplist'));
            if (!toplist || toplist.revision !== revision) throw conflict();
            const entries = new Map((toplist.entries || []).map((entry) => [entry.song.id, entry]));
            if (!Array.isArray(order) || order.length !== entries.size || new Set(order).size !== order.length
                || !order.every((id) => entries.has(id))) {
                throw new HttpError(400, 'De volgorde is ongeldig.');
            }
            const next = {
                ...toplist, revision: crypto.randomUUID(), updatedAt: now(), entries: order.map((id) => entries.get(id)),
            };
            // Firebase kan eerst null meegeven. Geef dan geen undefined terug, want dan stopt de transactie.
            const saved = await store.transaction(at('toplist'), (current) => (current?.revision === revision ? next : current));
            if (saved?.revision !== next.revision) throw conflict();
        },
        async createInvite({ replace }) {
            const toplist = await store.get(at('toplist'));
            if (!toplist?.entries?.length) throw new HttpError(400, 'Maak eerst de toplijst.');
            const inviteToken = crypto.randomBytes(32).toString('base64url');
            const invite = { status: 'invited', inviteHash: hmac('invite', inviteToken), expiresAt: now() + INVITE_MAX_AGE };
            const saved = await store.transaction(at('playlist'), (current) => (
                isCreating(current) || (current?.status === 'done' && replace !== true) ? current : invite
            ));
            if (saved.inviteHash !== invite.inviteHash) {
                throw new HttpError(409, 'De playlist is al gemaakt of wordt nu gemaakt. Vernieuw het dashboard.');
            }
            return { inviteToken };
        },
        async cleanup() {
            if (!(closesAt() + CLEANUP_DELAY <= now())) {
                throw new HttpError(400, 'Dit kan vanaf één minuut nadat het stemmen is gesloten.');
            }
            const votes = await store.get(at('votes')) || {};
            await store.update(root(), {
                signals: null,
                limits: null,
                ...Object.fromEntries(Object.keys(votes).flatMap((id) => (
                    ['signalHash', 'matchedWith', 'reason'].map((field) => [`votes/${id}/${field}`, null])
                ))),
            });
        },
    };

    return {
        search: route({
            async GET(req) {
                const query = (new URLSearchParams(req.url.split('?')[1]).get('q') || '').trim();
                if (query.length < 2 || query.length > 100) throw new HttpError(400, 'Gebruik 2 tot 100 tekens.');
                const tracks = await searchTracks(query);
                return { songs: tracks.map((track) => ({ ...track, sig: signSong(track) })) };
            },
        }),
        vote: route({
            async GET(req, res) {
                const vote = await store.get(at(`votes/${getVoterId(req, res)}`));
                return { songs: vote?.songs || [], closed: isClosed(), closesAt: closesAt() || null };
            },
            async PUT(req, res) {
                if (isClosed()) throw new HttpError(403, 'De stembussen zijn gesloten.', { closed: true });
                const { songs: input, signals } = await readBody(req);
                const songs = validSongs(input);
                const voterId = getVoterId(req, res);
                const path = `votes/${voterId}`;

                if (await store.get(at(path))) {
                    // Alleen deze velden bijwerken, zodat een besluit van de beheerder blijft staan.
                    await store.update(at(path), { songs, updatedAt: now() });
                } else {
                    const verdict = await judge(voterId, signals, req);
                    const vote = { songs, ...verdict, createdAt: now(), updatedAt: now() };
                    // Een gelijktijdig verzoek kan deze stem al hebben opgeslagen, en de beheerder kan al hebben besloten.
                    await store.transaction(at(path), (current) => (
                        current ? { ...current, songs, updatedAt: vote.updatedAt } : vote
                    ));
                }
                return { songs };
            },
        }),
        login: route({
            async POST(req, res) {
                const password = adminPassword();
                const body = await readBody(req);
                if (await countAttempt('login', networkOf(getIp(req))) > MAX_LOGINS_PER_HOUR) {
                    throw new HttpError(429, 'Te veel pogingen. Probeer het over een uur opnieuw.');
                }
                if (typeof body.password !== 'string' || !matches(body.password, password)) {
                    throw new HttpError(401, 'Dit wachtwoord klopt niet.');
                }
                const expires = now() + ADMIN_MAX_AGE * 1000;
                setCookie(res, 'admin', `${expires}.${hmac('admin', `${expires}\0${password}`)}`, ADMIN_MAX_AGE, 'Strict');
                return { ok: true };
            },
            async DELETE(req, res) {
                setCookie(res, 'admin', '', 0, 'Strict');
                return { ok: true };
            },
        }),
        playlist: route({
            async POST(req, res) {
                const { token, action } = await readBody(req);
                const playlist = await findInvite(token);
                if (action !== 'start') {
                    const toplist = await store.get(at('toplist'));
                    return {
                        name: playlistName(),
                        count: Math.min(toplist?.entries?.length || 0, PLAYLIST_SIZE),
                        status: playlist.status,
                        url: playlist.url,
                        hasCover: playlist.hasCover,
                    };
                }
                if (playlist.status === 'done') throw new HttpError(409, 'De playlist is al gemaakt.');
                if (isCreating(playlist)) throw new HttpError(409, 'De playlist wordt al gemaakt. Wacht een minuut.');

                // De cookie bewijst straks dat dezelfde browser terugkomt van Spotify.
                const state = crypto.randomBytes(32).toString('base64url');
                setCookie(res, 'spotify', `${token}.${state}`, CONNECT_MAX_AGE, 'Lax');
                return { url: playlistApi.authorizeUrl({ redirectUri: `${getOrigin(req)}/api/callback`, state }) };
            },
        }),
        callback: route({
            async GET(req, res) {
                const query = new URLSearchParams(req.url.split('?')[1]);
                const [token, state] = (readCookie(req, 'spotify') || '').split('.');
                setCookie(res, 'spotify', '', 0, 'Lax');
                if (!token || !state || !matches(state, query.get('state') || '')) {
                    return { redirect: '/playlist?melding=verlopen' };
                }

                let message;
                if (query.get('error')) {
                    message = query.get('error') === 'access_denied' ? 'geweigerd' : 'storing';
                } else if (!query.get('code')) {
                    message = 'storing';
                } else {
                    try {
                        message = await createPlaylist(token, query.get('code'), `${getOrigin(req)}/api/callback`);
                    } catch (error) {
                        console.error(error.message);
                        message = 'storing';
                    }
                }
                // Alles na # blijft in de browser en staat niet in serverlogs.
                return { redirect: `/playlist${message ? `?melding=${message}` : ''}#${encodeURIComponent(token)}` };
            },
        }),
        admin: route({
            async GET(req) {
                requireAdmin(req);
                return adminState();
            },
            async POST(req) {
                requireAdmin(req);
                const body = await readBody(req, MAX_ADMIN_BODY);
                if (typeof body.action !== 'string' || !Object.hasOwn(actions, body.action)) throw new HttpError(400, 'Deze actie bestaat niet.');
                const extra = await actions[body.action](body);
                return { ...await adminState(), ...extra };
            },
        }),
    };
};
