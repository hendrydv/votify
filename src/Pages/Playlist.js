import React, { useCallback, useEffect, useState } from 'react';
import { request } from '../Service/ApiService';

const MESSAGES = {
    geweigerd: 'Je hebt geen toestemming gegeven. Er is geen playlist gemaakt.',
    'geen-toegang': 'Spotify gaf geen toestemming. Vraag de beheerder om het e-mailadres van jouw Spotify-account toe te voegen en probeer het daarna opnieuw.',
    storing: 'Er ging iets mis bij Spotify. Staat er een lege playlist in je account? Die mag je verwijderen. Probeer het daarna opnieuw.',
    bezig: 'De playlist wordt al gemaakt. Wacht een minuut en laad de pagina opnieuw.',
    verlopen: 'De koppeling met Spotify is verlopen. Open de link die je hebt gekregen opnieuw.',
};

function Playlist() {
    // De code staat na #, zodat die niet in serverlogs komt.
    const [token] = useState(() => window.location.hash.slice(1));
    const [notice] = useState(() => MESSAGES[new URLSearchParams(window.location.search).get('melding')]);
    const [playlist, setPlaylist] = useState(null);
    const [error, setError] = useState('');
    const [connecting, setConnecting] = useState(false);

    const load = useCallback(() => {
        if (!token) {
            setError('Deze link is niet compleet. Open de hele link die je hebt gekregen.');
            return;
        }
        setError('');
        request('playlist', { method: 'POST', body: { token } }).then(setPlaylist).catch(({ message }) => setError(message));
    }, [token]);

    useEffect(load, [load]);

    const connect = async () => {
        if (connecting) return;
        setConnecting(true);
        setError('');
        try {
            const { url } = await request('playlist', { method: 'POST', body: { token, action: 'start' } });
            window.location.assign(url);
        } catch (connectError) {
            setError(connectError.message);
            setConnecting(false);
        }
    };

    const isDone = playlist?.status === 'done';

    return (
        <main className="playlist-page">
            <img src="/logo512.png" alt="Caravan Kollumersweach, Top 100" width="220" height="220" />
            <h1>{isDone ? 'De playlist staat klaar!' : 'Zet de Top 100 op Spotify'}</h1>
            {!isDone && notice && <p className="admin-notice" role="alert">{notice}</p>}
            {error && !(notice && !token) && <p className="is-error" role="alert">{error}</p>}
            {!playlist && !error && <p role="status">Laden…</p>}
            {!playlist && error && token && <button type="button" className="button-ghost" onClick={load}>Opnieuw proberen</button>}

            {isDone && (
                <>
                    <p><b>{playlist.name}</b> staat in het gekoppelde Spotify-account.</p>
                    {!playlist.hasCover && <p>Alleen de afbeelding is niet gelukt. Die kun je in Spotify zelf toevoegen.</p>}
                    <a className="button" href={playlist.url} target="_blank" rel="noreferrer">Open op Spotify ↗</a>
                </>
            )}
            {playlist && !isDone && (
                <>
                    <p>
                        Er komt één openbare playlist in jouw Spotify-account: <b>{playlist.name}</b>, met{' '}
                        <b>{playlist.count} {playlist.count === 1 ? 'nummer' : 'nummers'}</b> en deze afbeelding.
                    </p>
                    <button type="button" className="button" onClick={connect} aria-disabled={connecting}>
                        {connecting ? 'Naar Spotify…' : 'Verbinden met Spotify'}
                    </button>
                    <p className="hint">
                        Je logt in bij Spotify zelf. Wij zien je wachtwoord niet en bewaren de toegang tot je account
                        niet. Na afloop kun je die toegang bij Spotify ook intrekken onder Apps beheren.
                    </p>
                </>
            )}
        </main>
    );
}

export default Playlist;
