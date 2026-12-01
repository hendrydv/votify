module.exports = function createSearch({ env, fetch = globalThis.fetch, now = Date.now }) {
    let token;
    let expiresAt = 0;
    let pendingToken;
    let pausedUntil = 0;

    const request = async (url, options) => {
        const response = await fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
        if (!response.ok) {
            if (response.status === 401) expiresAt = 0;
            if (response.status === 429) pausedUntil = now() + (Number(response.headers.get('retry-after')) || 30) * 1000;
            throw new Error(`Spotify antwoordde met status ${response.status}`);
        }
        return response.json();
    };

    const fetchToken = async () => {
        const credentials = Buffer.from(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`).toString('base64');
        const data = await request('https://accounts.spotify.com/api/token', {
            method: 'POST',
            headers: { Authorization: `Basic ${credentials}` },
            body: new URLSearchParams({ grant_type: 'client_credentials' }),
        });
        token = data.access_token;
        expiresAt = now() + (data.expires_in - 60) * 1000;
    };

    const getToken = async () => {
        if (now() >= expiresAt) {
            pendingToken ??= fetchToken().finally(() => { pendingToken = undefined; });
            await pendingToken;
        }
        return token;
    };

    return async (query) => {
        if (now() < pausedUntil) throw new Error('Spotify is tijdelijk gepauzeerd na een 429');
        const params = new URLSearchParams({ q: query, type: 'track', limit: '5', market: 'NL' });
        const data = await request(`https://api.spotify.com/v1/search?${params}`, {
            headers: { Authorization: `Bearer ${await getToken()}` },
        });
        return data.tracks.items.map(({ id, name, artists, album }) => ({
            id,
            name,
            artists: artists.map((artist) => artist.name),
            image: album.images.at(-1)?.url || '',
        }));
    };
};
