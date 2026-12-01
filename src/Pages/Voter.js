import React, { useCallback, useEffect, useRef, useState } from 'react';
import Archive from '../Component/Archive';
import Boom from '../Component/Boom';
import Footer from '../Component/Footer';
import Hero from '../Component/Hero';
import SavedSongs, { MAX_SAVED_SONGS } from '../Component/SavedSongs';
import SearchField from '../Component/SearchField';
import Tuner from '../Component/Tuner';
import { request } from '../Service/ApiService';
import { getSignals } from '../Service/SignalService';
import TimeOver from './TimeOver';

const idsOf = (songs) => songs.map((song) => song.id).sort().join();
const formatDate = (time) => new Intl.DateTimeFormat('nl-NL', {
    day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam',
}).format(time);

function Voter() {
    const [page, setPage] = useState({ status: 'loading' });
    const [songs, setSongs] = useState([]);
    const [savedIds, setSavedIds] = useState('');
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');
    const [showBoom, setShowBoom] = useState(false);
    const searchRef = useRef(null);
    const consoleRef = useRef(null);
    const sendingRef = useRef(false);

    const isSaved = songs.length > 0 && idsOf(songs) === savedIds;

    const load = useCallback(() => {
        setPage({ status: 'loading' });
        request('vote').then((vote) => {
            setSongs(vote.songs);
            setSavedIds(idsOf(vote.songs));
            setPage({ status: vote.closed ? 'closed' : 'ready', closesAt: vote.closesAt });
        }).catch((loadError) => setPage({ status: 'error', message: loadError.message }));
    }, []);

    useEffect(load, [load]);

    const retry = () => {
        consoleRef.current.focus({ preventScroll: true });
        load();
    };

    const add = (song) => {
        setError('');
        setSongs((current) => (
            current.length >= MAX_SAVED_SONGS || current.some(({ id }) => id === song.id) ? current : [...current, song]
        ));
    };

    const remove = (song) => {
        setError('');
        setSongs((current) => current.filter(({ id }) => id !== song.id));
    };

    const focusSearch = () => {
        searchRef.current.focus({ preventScroll: true });
        searchRef.current.closest('section').scrollIntoView();
    };

    const send = async () => {
        if (sendingRef.current || isSaved) return;
        sendingRef.current = true;
        setSending(true);
        setError('');
        try {
            const vote = await request('vote', { method: 'PUT', body: { songs, signals: getSignals() } });
            setSavedIds(idsOf(vote.songs));
            setShowBoom(true);
        } catch (sendError) {
            if (sendError.closed) setPage({ status: 'closed', closedWhileVoting: true });
            else setError(sendError.message);
        } finally {
            sendingRef.current = false;
            setSending(false);
        }
    };

    if (page.status === 'closed') return <TimeOver closedWhileVoting={page.closedWhileVoting} />;

    let status = 'Nog niet verstuurd';
    if (songs.length === 0) status = savedIds ? 'Je vorige stem blijft staan' : 'Nog niets gekozen';
    if (isSaved) status = 'Je stem is ontvangen';

    return (
        <>
            <Hero>
                <h1>Jouw 10.<br />Onze Top 100.</h1>
                <p>
                    Welke nummers mogen mee in de caravan? Kies je favorieten en verstuur je lijst.
                    {page.closesAt && <> Stemmen kan tot <b>{formatDate(page.closesAt)}</b>.</>}
                </p>
            </Hero>

            <main>
                <div className="console" ref={consoleRef} tabIndex={-1}>
                    {page.status === 'loading' && <p className="console-message" role="status">De radio wordt aangezet…</p>}
                    {page.status === 'error' && (
                        <div className="console-message" role="alert">
                            <p>{page.message}</p>
                            <button type="button" className="button" onClick={retry}>Opnieuw proberen</button>
                        </div>
                    )}
                    {page.status === 'ready' && (
                        <>
                            <Tuner count={songs.length} />
                            <div className="console-grid">
                                <SearchField inputRef={searchRef} chosenIds={songs.map((song) => song.id)}
                                             isFull={songs.length >= MAX_SAVED_SONGS}
                                             onAdd={add} />
                                <SavedSongs songs={songs} onPick={focusSearch} onRemove={remove} />
                            </div>
                        </>
                    )}
                </div>
                <Archive />
            </main>
            <Footer />

            {page.status === 'ready' && (
                <div className="vote-bar" role="region" aria-label="Je stem versturen">
                    <div className="vote-bar-inner">
                        <strong key={songs.length} className="vote-count" aria-hidden="true">
                            {songs.length}<small>/{MAX_SAVED_SONGS}</small>
                        </strong>
                        <span className={`vote-status ${error ? 'is-error' : ''}`} role="status">
                            <span className="sr-only">
                                {songs.length} van {MAX_SAVED_SONGS} gekozen.{songs.length >= MAX_SAVED_SONGS && ' Je lijst is vol.'}{' '}
                            </span>
                            {error || status}
                        </span>
                        {songs.length === 0 ? (
                            <button type="button" className="button" onClick={focusSearch}>Kies nummers</button>
                        ) : (
                            <button type="button" className="button" onClick={send} aria-disabled={sending || isSaved}>
                                {sending ? 'Versturen…' : isSaved ? 'Verstuurd ✓' : 'Verstuur lijst'}
                            </button>
                        )}
                    </div>
                </div>
            )}
            <Boom open={showBoom} onClose={() => setShowBoom(false)} />
        </>
    );
}

export default Voter;
