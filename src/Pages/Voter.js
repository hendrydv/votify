import React, { useCallback, useEffect, useRef, useState } from 'react';
import Archive from '../Component/Archive';
import Boom from '../Component/Boom';
import Footer from '../Component/Footer';
import Hero from '../Component/Hero';
import SavedSongs, { MAX_SAVED_SONGS } from '../Component/SavedSongs';
import SearchField from '../Component/SearchField';
import Tuner from '../Component/Tuner';
import { request } from '../Service/ApiService';
import { canRetry, createAutoSave } from '../Service/AutoSave';
import { getSignals } from '../Service/SignalService';
import TimeOver from './TimeOver';

const idsOf = (songs) => songs.map((song) => song.id).sort().join();
const formatDate = (time) => new Intl.DateTimeFormat('nl-NL', {
    day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam',
}).format(time);

// Zonder cookies zou elke automatische opslag als nieuwe stem binnenkomen.
const AUTO_SAVE = navigator.cookieEnabled;

function Voter() {
    const [page, setPage] = useState({ status: 'loading' });
    const [songs, setSongs] = useState([]);
    const [savedIds, setSavedIds] = useState('');
    const [finishing, setFinishing] = useState(false);
    const [error, setError] = useState('');
    const [showBoom, setShowBoom] = useState(false);
    const searchRef = useRef(null);
    const consoleRef = useRef(null);
    const finishingRef = useRef(false);
    const saverRef = useRef(null);
    saverRef.current ??= createAutoSave({
        enabled: AUTO_SAVE,
        // Met keepalive kan het opslaan doorgaan als de pagina sluit.
        save: (list) => request('vote', { method: 'PUT', keepalive: true, body: { songs: list, signals: getSignals() } }),
        onSaved: (list) => {
            setSavedIds(idsOf(list));
            setError('');
        },
        onError: (saveError) => {
            if (saveError.closed) {
                setPage({ status: 'closed', closedWhileVoting: true });
                return;
            }
            // Na een storing is niet zeker welke lijst de server heeft, dus sla ook een teruggedraaide wijziging op.
            if (canRetry(saveError)) setSavedIds(null);
            setError(saveError.message);
        },
    });
    const saver = saverRef.current;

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

    useEffect(() => {
        if (page.status === 'ready') saver.change(songs.length > 0 && !isSaved ? songs : null);
    }, [saver, page.status, songs, isSaved]);

    useEffect(() => {
        // Op telefoons is dit vaak het laatste moment voordat de pagina stopt.
        const leaveWhenHidden = () => document.visibilityState === 'hidden' && saver.leave();
        document.addEventListener('visibilitychange', leaveWhenHidden);
        window.addEventListener('pagehide', saver.leave);
        return () => {
            document.removeEventListener('visibilitychange', leaveWhenHidden);
            window.removeEventListener('pagehide', saver.leave);
        };
    }, [saver]);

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

    const finish = async () => {
        if (finishingRef.current) return;
        finishingRef.current = true;
        setFinishing(true);
        setError('');
        if (await saver.flush()) setShowBoom(true);
        finishingRef.current = false;
        setFinishing(false);
    };

    if (page.status === 'closed') return <TimeOver closedWhileVoting={page.closedWhileVoting} />;

    let status = AUTO_SAVE ? 'Opslaan…' : 'Nog niet opgeslagen';
    if (songs.length === 0) status = savedIds ? 'Je vorige stem blijft staan' : 'Nog niets gekozen';
    if (isSaved) status = AUTO_SAVE ? 'Automatisch opgeslagen' : 'Opgeslagen';

    return (
        <>
            <Hero>
                <h1>Jouw 10.<br />Onze Top 100.</h1>
                <p>
                    Welke nummers moeten mee in de Caravan Top 100 volgens jou? Kies je favorieten.{' '}
                    {AUTO_SAVE ? 'Je lijst wordt automatisch opgeslagen.' : 'Klik daarna op Klaar om je lijst op te slaan.'}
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
                <div className="vote-bar" role="region" aria-label="Je stem">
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
                            <button type="button" className="button" onClick={finish} aria-disabled={finishing}>
                                {finishing ? 'Opslaan…' : 'Klaar!'}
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
