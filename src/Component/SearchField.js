import React, { useEffect, useState } from 'react';
import { request } from '../Service/ApiService';
import SongRow from './SongRow';

function SearchField({ inputRef, chosenIds, isFull, onAdd }) {
    const [query, setQuery] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [result, setResult] = useState({ status: 'idle', songs: [] });
    const term = query.trim();

    useEffect(() => {
        if (term.length < 2) {
            setResult({ status: 'idle', songs: [] });
            return undefined;
        }

        const controller = new AbortController();
        setResult({ status: 'loading', songs: [] });
        const timer = setTimeout(() => {
            request(`search?q=${encodeURIComponent(term)}`, { signal: controller.signal })
                .then(({ songs }) => setResult({ status: 'done', songs }))
                .catch((error) => {
                    if (!controller.signal.aborted) setResult({ status: 'error', songs: [], message: error.message });
                });
        }, 350);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [term, attempt]);

    const statusText = {
        idle: 'Typ minstens 2 letters.',
        loading: 'Even zoeken…',
        error: result.message,
        done: result.songs.length ? `${result.songs.length} ${result.songs.length === 1 ? 'nummer' : 'nummers'} gevonden` : 'Niets gevonden. Probeer een andere titel of artiest.',
    }[result.status];

    return (
        <section className="panel" aria-labelledby="search-title">
            <h2 id="search-title">Zoek je nummers</h2>
            <label htmlFor="song-search">Nummer of artiest</label>
            <input id="song-search" ref={inputRef} type="search" value={query} maxLength={100} autoComplete="off"
                   enterKeyHint="search" placeholder="Bijv. een titel of artiest"
                   onChange={(event) => setQuery(event.target.value)}
                   onKeyDown={(event) => event.key === 'Enter' && navigator.maxTouchPoints > 0 && event.target.blur()} />
            <p className={`hint ${result.status === 'error' ? 'is-error' : ''}`} role="status">{statusText}</p>
            {result.status === 'error' && (
                <button type="button" className="button-ghost" onClick={() => {
                    inputRef.current.focus();
                    setAttempt(attempt + 1);
                }}>Opnieuw zoeken</button>
            )}

            {result.status === 'loading' && (
                <div className="skeletons" aria-hidden="true"><i /><i /><i /></div>
            )}

            <ul className="results">
                {result.songs.map((song) => {
                    const chosen = chosenIds.includes(song.id);
                    return (
                        <li key={song.id} className={`song ${chosen ? 'is-chosen' : ''}`}>
                            <SongRow song={song}>
                                <button type="button" className="song-add" aria-disabled={chosen || isFull}
                                        onClick={() => !chosen && !isFull && onAdd(song)}
                                        aria-label={chosen ? `${song.name} is gekozen` : `${song.name} toevoegen`}>
                                    {chosen ? '✓' : '+'}
                                </button>
                            </SongRow>
                        </li>
                    );
                })}
            </ul>
            {isFull && result.songs.length > 0 && <p className="hint">Je lijst is vol. Haal eerst een nummer weg.</p>}
            <p className="credit">Nummers en hoezen komen van Spotify.</p>
        </section>
    );
}

export default SearchField;
