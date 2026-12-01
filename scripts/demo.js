// Lokale demo met nepdata in het geheugen. Gebruikt geen echte database, Spotify of .env.
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const createHandlers = require('../server/handlers');
const createMemoryStore = require('../test/memory-store');

const PORT = Number(process.env.PORT) || 3100;
// Bij elke start nieuw, zodat er geen wachtwoord in de code staat.
const ADMIN_PASSWORD = randomUUID();
const BUILD = path.join(__dirname, '../build');
const TYPES = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff',
};
const TITLES = [
    'Zomer in de caravan', 'Rondje om de kerk', 'Laatste ronde', 'Over de dijk', 'Wind mee',
    'Nacht in het dorp', 'Nog één keer', 'Roze lucht', 'De hele straat zingt', 'Tot de zon opkomt', 'Knal',
    'Een heel lang lied over een rit door Friesland dat maar door blijft gaan (Live in het feestlokaal)',
];
const TRACKS = TITLES.map((name, i) => ({
    id: `demo${String(i).padStart(18, '0')}`, name, artists: [i % 2 ? 'Demo Duo' : 'De Voorbeelden'], image: '',
}));

const handlers = createHandlers({
    store: createMemoryStore(),
    env: {
        APP_SECRET: randomUUID(),
        ADMIN_PASSWORD,
        EDITION: 'demo',
        VOTING_CLOSES_AT: process.env.DEMO_CLOSES_AT || '2099-12-26T23:59:59+01:00',
    },
    secure: false,
    getIp: (req) => req.socket.remoteAddress,
    getOrigin: (req) => `http://${req.headers.host}`,
    // Nep-Spotify: geeft meteen toestemming en maakt niets echt aan.
    playlistApi: {
        authorizeUrl: ({ redirectUri, state }) => `${redirectUri}?${new URLSearchParams({ code: 'demo', state })}`,
        create: async ({ name, trackIds }) => {
            console.log(`Demo-playlist: ${name}, ${trackIds.length} nummers`);
            return { id: 'demo000000000000000000', hasCover: true };
        },
    },
    searchTracks: async (query) => {
        if (query === 'fout') throw new Error('Nagebootste zoekfout');
        const found = TRACKS.filter((track) => `${track.name} ${track.artists}`.toLowerCase().includes(query.toLowerCase()));
        return found.slice(0, 5);
    },
});

http.createServer(async (req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname.startsWith('/api/')) {
        const name = pathname.slice(5);
        if (!Object.hasOwn(handlers, name)) {
            res.statusCode = 404;
            return res.end();
        }
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        try {
            req.body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : undefined;
        } catch {
            req.body = undefined;
        }
        return handlers[name](req, res);
    }

    const file = path.join(BUILD, path.normalize(pathname));
    const exists = file.startsWith(BUILD) && fs.existsSync(file) && fs.statSync(file).isFile();
    const target = exists ? file : path.join(BUILD, 'index.html');
    res.setHeader('Content-Type', TYPES[path.extname(target)] || 'application/octet-stream');
    fs.createReadStream(target).pipe(res);
}).listen(PORT, '127.0.0.1', () => {
    console.log(`Demo: http://localhost:${PORT}`);
    console.log(`Wachtwoord voor het dashboard (alleen voor deze demo): ${ADMIN_PASSWORD}`);
});
