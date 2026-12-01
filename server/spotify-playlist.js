const fs = require('node:fs');
const path = require('node:path');

const API = 'https://api.spotify.com/v1';
const SCOPES = 'playlist-modify-public ugc-image-upload';

// Gebruikt de toegang van de Spotify-gebruiker één keer en bewaart die niet.
module.exports = function createPlaylistApi({ env, fetch = globalThis.fetch }) {
    const request = async (method, url, headers, body) => {
        // Korter dan maxDuration in vercel.json, ook als alle verzoeken traag zijn.
        const response = await fetch(url, { method, headers, body, signal: AbortSignal.timeout(6000) });
        if (!response.ok) {
            throw Object.assign(new Error(`Spotify antwoordde met status ${response.status}`), { status: response.status });
        }
        return response;
    };

    return {
        authorizeUrl: ({ redirectUri, state }) => `https://accounts.spotify.com/authorize?${new URLSearchParams({
            client_id: env.SPOTIFY_CLIENT_ID,
            response_type: 'code',
            redirect_uri: redirectUri,
            scope: SCOPES,
            state,
            show_dialog: 'true',
        })}`,

        async create({ code, redirectUri, name, description, trackIds }) {
            const credentials = Buffer.from(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`).toString('base64');
            const tokenResponse = await request('POST', 'https://accounts.spotify.com/api/token',
                { Authorization: `Basic ${credentials}` },
                new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri }));
            const authorization = { Authorization: `Bearer ${(await tokenResponse.json()).access_token}` };
            const json = { ...authorization, 'Content-Type': 'application/json' };

            const playlist = await request('POST', `${API}/me/playlists`, json, JSON.stringify({ name, description, public: true }));
            const { id } = await playlist.json();
            await request('POST', `${API}/playlists/${id}/items`, json,
                JSON.stringify({ uris: trackIds.map((trackId) => `spotify:track:${trackId}`) }));

            try {
                const cover = fs.readFileSync(path.join(__dirname, 'playlist-cover.jpg')).toString('base64');
                await request('PUT', `${API}/playlists/${id}/images`, { ...authorization, 'Content-Type': 'image/jpeg' }, cover);
                return { id, hasCover: true };
            } catch (error) {
                console.error(`Playlistafbeelding uploaden mislukt: ${error.message}`);
                return { id, hasCover: false };
            }
        },
    };
};
