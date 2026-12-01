import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ReactSortable } from 'react-sortablejs';
import { request } from '../Service/ApiService';

const STATUS = { pending: 'Te controleren', counted: 'Telt mee', rejected: 'Afgewezen' };
const REASON = {
    match: 'Zelfde apparaatkenmerken en netwerk als een eerdere stem',
    limit: 'Meer dan 15 nieuwe stemmen binnen een uur vanaf dit netwerk',
    signals: 'Apparaatkenmerken of netwerk ontbreken',
};
const formatTime = (time) => new Date(time).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' });
const formatGap = (ms) => {
    const minutes = Math.round(Math.abs(ms) / 60000);
    return minutes < 120 ? `${minutes} ${minutes === 1 ? 'minuut' : 'minuten'}` : `${Math.round(minutes / 60)} uur`;
};

function Login({ notice, onLogin }) {
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const sending = useRef(false);

    const submit = (event) => {
        event.preventDefault();
        if (sending.current) return;
        sending.current = true;
        setError('');
        request('login', { method: 'POST', body: { password } })
            .then(onLogin, ({ message }) => setError(message))
            .finally(() => { sending.current = false; });
    };

    return (
        <form className="login" onSubmit={submit}>
            <h1 className="text-5xl">Beheer</h1>
            {notice && <p className="admin-notice" role="alert">{notice}</p>}
            <label htmlFor="password">Wachtwoord</label>
            <input id="password" type="password" autoComplete="current-password" required value={password}
                   onChange={(event) => setPassword(event.target.value)} />
            <button type="submit" className="button">Inloggen</button>
            <p className="is-error" role="alert">{error}</p>
        </form>
    );
}

const SongNames = ({ songs }) => (
    <ol>{songs.map((song) => <li key={song.id}>{song.artists.join(', ')} – {song.name}</li>)}</ol>
);

function StatusButtons({ vote, name, setStatus, busy }) {
    return (
        <div className="admin-tools">
            {vote.status !== 'counted' && (
                <button type="button" className="button-ghost" disabled={busy} aria-label={`Laten meetellen: ${name}`}
                        onClick={() => setStatus([vote.id], 'counted')}>Laten meetellen</button>
            )}
            {vote.status !== 'rejected' && (
                <button type="button" className="button-ghost" disabled={busy} aria-label={`Afwijzen: ${name}`}
                        onClick={() => setStatus([vote.id], 'rejected')}>Afwijzen</button>
            )}
            {vote.status !== 'pending' && (
                <button type="button" className="button-ghost" disabled={busy} aria-label={`Opnieuw controleren: ${name}`}
                        onClick={() => setStatus([vote.id], 'pending')}>Opnieuw controleren</button>
            )}
        </div>
    );
}

function Votes({ votes, filter, act, busy }) {
    const [selected, setSelected] = useState([]);
    const shown = votes.filter((vote) => filter === 'all' || vote.status === filter).sort((a, b) => b.createdAt - a.createdAt);
    const ids = selected.filter((id) => shown.some((vote) => vote.id === id));
    const numbers = new Map([...votes].sort((a, b) => a.createdAt - b.createdAt).map(({ id }, index) => [id, `stem ${index + 1}`]));
    const setStatus = async (voteIds, status) => {
        const saved = await act({ action: 'setStatus', ids: voteIds, status }, 'De status is gewijzigd.');
        if (saved) setSelected((current) => current.filter((id) => !voteIds.includes(id)));
    };
    const toggle = (id) => setSelected(ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]);

    if (!shown.length) return <p>Hier staan geen stemmen.</p>;

    return (
        <>
            <div className="admin-tools">
                <button type="button" className="button-ghost" onClick={() => setSelected(ids.length === shown.length ? [] : shown.map(({ id }) => id))}>
                    {ids.length === shown.length ? 'Niets selecteren' : 'Alles selecteren'}
                </button>
                <button type="button" className="button-ghost" disabled={busy || !ids.length} onClick={() => setStatus(ids, 'counted')}>Selectie laten meetellen ({ids.length})</button>
                <button type="button" className="button-ghost" disabled={busy || !ids.length} onClick={() => setStatus(ids, 'rejected')}>Selectie afwijzen ({ids.length})</button>
            </div>
            {shown.map((vote) => {
                const earlier = votes.find(({ id }) => id === vote.matchedWith);
                const same = earlier && vote.songs.filter((song) => earlier.songs.some(({ id }) => id === song.id)).length;
                return (
                    <article key={vote.id} className="admin-card">
                        <label>
                            <input type="checkbox" checked={ids.includes(vote.id)} onChange={() => toggle(vote.id)} />
                            {numbers.get(vote.id)} · {formatTime(vote.createdAt)} · {STATUS[vote.status]}
                        </label>
                        {vote.reason && <p>{REASON[vote.reason]}</p>}
                        {vote.matchedWith && !earlier && <p>De eerdere stem is niet gevonden. Mogelijk is het opslaan daarvan mislukt.</p>}
                        {earlier && <p><b>{same} {same === 1 ? 'nummer' : 'nummers'} hetzelfde</b>, met {formatGap(vote.createdAt - earlier.createdAt)} ertussen.</p>}
                        <div className="admin-compare">
                            <div>
                                <SongNames songs={vote.songs} />
                                <StatusButtons vote={vote} name={numbers.get(vote.id)} setStatus={setStatus} busy={busy} />
                            </div>
                            {earlier && (
                                <div>
                                    <p>Eerdere stem ({numbers.get(earlier.id)}): {formatTime(earlier.createdAt)} · {STATUS[earlier.status]}</p>
                                    <SongNames songs={earlier.songs} />
                                    <StatusButtons vote={earlier} name={numbers.get(earlier.id)} setStatus={setStatus} busy={busy} />
                                </div>
                            )}
                        </div>
                    </article>
                );
            })}
        </>
    );
}

function TopList({ state, pending, draft, setDraft, act, busy }) {
    const { toplist, stale } = state;
    const entries = toplist?.entries || [];
    const savedOrder = entries.map(({ song }) => song.id);
    const outdatedDraft = draft && draft.revision !== toplist?.revision;
    const order = draft && !outdatedDraft ? draft.order : savedOrder;
    const changed = order.some((id, i) => id !== savedOrder[i]);
    const byId = new Map(entries.map((entry) => [entry.song.id, entry]));
    const list = order.map((id) => ({ ...byId.get(id), id }));

    const reorder = (next) => {
        const nextOrder = next.map(({ id }) => id);
        // ReactSortable roept dit ook aan zonder dat de volgorde is veranderd.
        if (busy || nextOrder.join() === order.join()) return;
        setDraft(nextOrder.join() === savedOrder.join() ? null : { revision: toplist.revision, order: nextOrder });
    };

    const create = async () => {
        const warnings = [
            pending > 0 && `Nog te controleren: ${pending} ${pending === 1 ? 'stem' : 'stemmen'}. Wat nog niet is gecontroleerd, telt nu niet mee.`,
            toplist && 'De huidige toplijst en de handmatige volgorde worden overschreven, ook als je die nog niet hebt opgeslagen.',
        ].filter(Boolean);
        if (warnings.length && !window.confirm(`${warnings.join('\n')}\n\nDoorgaan?`)) return;
        const body = { action: 'createToplist', revision: toplist?.revision ?? null, pending };
        if (await act(body, 'De toplijst is gemaakt.')) setDraft(null);
    };
    const save = async () => {
        const body = { action: 'saveToplist', order, revision: toplist.revision };
        if (await act(body, 'De volgorde is opgeslagen.')) setDraft(null);
    };
    const move = (index, step) => {
        if (busy || !list[index + step]) return;
        const next = [...list];
        [next[index], next[index + step]] = [next[index + step], next[index]];
        reorder(next);
    };

    return (
        <>
            {outdatedDraft && (
                <p className="admin-notice" role="status">
                    De toplijst is intussen gewijzigd. Je niet-opgeslagen volgorde past niet meer en is niet toegepast.{' '}
                    <button type="button" className="underline" onClick={() => setDraft(null)}>Melding sluiten</button>
                </p>
            )}
            {stale && <p className="admin-notice">Deze toplijst is verouderd. Er zijn sindsdien stemmen veranderd.</p>}
            <div className="admin-tools">
                <button type="button" className="button" disabled={busy} onClick={create}>{toplist ? 'Toplijst opnieuw maken' : 'Toplijst maken'}</button>
                <button type="button" className="button-ghost" disabled={busy || !changed}
                        onClick={save}>
                    {changed ? 'Volgorde opslaan' : 'Geen wijzigingen'}
                </button>
            </div>
            <p className="hint">Sleep een nummer of gebruik de pijltjes. Onder nummer 100 staat een roze lijn.</p>
            <ReactSortable list={list} setList={reorder} disabled={busy} filter="button" preventOnFilter={false} delay={150} delayOnTouchOnly>
                {list.map(({ id, song, count }, index) => (
                    <div key={id} className={`admin-row ${index === 99 ? 'is-last' : ''}`}>
                        <b>{index + 1}</b>
                        <span>{song.artists.join(', ')} – {song.name} ({count} {count === 1 ? 'stem' : 'stemmen'})</span>
                        <button type="button" aria-disabled={busy || index === 0} onClick={() => move(index, -1)} aria-label={`${song.name} omhoog`}>↑</button>
                        <button type="button" aria-disabled={busy || index === list.length - 1} onClick={() => move(index, 1)} aria-label={`${song.name} omlaag`}>↓</button>
                    </div>
                ))}
            </ReactSortable>
        </>
    );
}

function SpotifyPlaylist({ state, hasDraft, act, busy }) {
    const { playlist, toplist, inviteToken, stale } = state;
    const [copied, setCopied] = useState(false);
    const link = inviteToken && `${window.location.origin}/playlist#${inviteToken}`;
    const isDone = playlist?.status === 'done';
    const isExpired = playlist && !isDone && playlist.expiresAt < Date.now();

    const create = async () => {
        const warnings = [
            hasDraft && 'Je nieuwe volgorde is nog niet opgeslagen en komt dus niet in de playlist.',
            stale && 'De toplijst is verouderd.',
            isDone && 'Er is al een playlist. Met een nieuwe link komt er nog een bij. De oude playlist blijft bestaan.',
            playlist && !isDone && !isExpired && 'De vorige link werkt daarna niet meer.',
        ].filter(Boolean);
        if (warnings.length && !window.confirm(`${warnings.join('\n')}\n\nDoorgaan?`)) return;
        setCopied(false);
        await act({ action: 'createInvite', replace: isDone }, 'De link is gemaakt.');
    };
    const copy = () => navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false));

    return (
        <section className="admin-card mt-10" aria-labelledby="playlist-title">
            <h3 id="playlist-title">Spotify-playlist</h3>
            {isDone && <p>De playlist is gemaakt. <a className="underline" href={playlist.url} target="_blank" rel="noreferrer">Open op Spotify ↗</a></p>}
            {isDone && !playlist.hasCover && <p>De afbeelding is niet gelukt. Voeg die in Spotify zelf toe.</p>}
            {playlist?.status === 'creating' && <p>De playlist wordt gemaakt. Vernieuw het dashboard over een minuut.</p>}
            {playlist?.status === 'invited' && (
                <p>{isExpired ? 'De link is verlopen.' : `Er is een link gemaakt. Die werkt tot ${formatTime(playlist.expiresAt)}.`}</p>
            )}
            <p className="hint">
                Maak een link voor degene die de playlist in een eigen Spotify-account wil zetten. Voeg dat account
                eerst toe in het Spotify-dashboard. De eerste 100 nummers gaan mee, met nummer 1 bovenaan. De opgeslagen
                volgorde op het moment van toestemming telt. Deel de link alleen met die persoon.
            </p>
            <button type="button" className="button-ghost" disabled={busy || !toplist?.entries.length} onClick={create}>
                {playlist ? 'Nieuwe link maken' : 'Link maken'}
            </button>
            {link && (
                <div className="invite">
                    <label htmlFor="invite-link">Kopieer de link nu. Na vernieuwen zie je hem niet meer.</label>
                    <input id="invite-link" type="text" readOnly value={link} onFocus={(event) => event.target.select()} />
                    <button type="button" className="button" onClick={copy}>{copied ? 'Gekopieerd ✓' : 'Link kopiëren'}</button>
                </div>
            )}
        </section>
    );
}

function Dashboard() {
    const [state, setState] = useState(null);
    const [needsLogin, setNeedsLogin] = useState(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [tab, setTab] = useState('pending');
    const [message, setMessage] = useState('');
    const [loginNotice, setLoginNotice] = useState('');
    // Staat hier, zodat de volgorde bewaard blijft bij een ander tabblad, vernieuwen of opnieuw inloggen.
    const [draft, setDraft] = useState(null);
    const headingRef = useRef(null);
    const hasState = useRef(false);

    const run = useCallback(async (options) => {
        setBusy(true);
        setError('');
        setMessage('');
        try {
            setState(await request('admin', options));
            hasState.current = true;
            return true;
        } catch (requestError) {
            if (requestError.status === 401) {
                setLoginNotice(hasState.current ? 'Je sessie is verlopen. De laatste actie is niet uitgevoerd.' : '');
                setNeedsLogin(true);
            } else {
                // Na een conflict zijn de gegevens op het scherm verouderd.
                if (requestError.status === 409) await request('admin').then(setState).catch(() => {});
                setError(requestError.message);
            }
            return false;
        } finally {
            setBusy(false);
        }
    }, []);
    const act = async (body, success) => {
        const saved = await run({ method: 'POST', body });
        if (saved) setMessage(success);
        return saved;
    };

    useEffect(() => { run(); }, [run]);

    // Een knop die uitgaat of verdwijnt, raakt de focus kwijt.
    useEffect(() => {
        if (!busy && document.activeElement === document.body) headingRef.current?.focus({ preventScroll: true });
    }, [busy]);

    const login = () => {
        setNeedsLogin(false);
        run();
    };

    const logout = async () => {
        if (draft && !window.confirm('Je volgorde is nog niet opgeslagen. Toch uitloggen?')) return;
        setBusy(true);
        try {
            await request('login', { method: 'DELETE' });
            setState(null);
            setDraft(null);
            setMessage('');
            setLoginNotice('');
            hasState.current = false;
            setNeedsLogin(true);
        } catch (logoutError) {
            setError(logoutError.message);
        } finally {
            setBusy(false);
        }
    };

    const cleanup = () => {
        if (window.confirm('Controlegegevens definitief verwijderen? Doe dit pas na de uitslag. Dit kan niet ongedaan worden gemaakt. Stemmen en toplijst blijven bewaard.')) {
            act({ action: 'cleanup' }, 'De controlegegevens zijn verwijderd.');
        }
    };

    if (needsLogin) return <main className="admin"><Login notice={loginNotice} onLogin={login} /></main>;

    const countOf = (status) => state.votes.filter((vote) => vote.status === status).length;
    const tabs = state && {
        pending: `Te controleren (${countOf('pending')})`,
        counted: `Telt mee (${countOf('counted')})`,
        rejected: `Afgewezen (${countOf('rejected')})`,
        all: `Alle stemmen (${state.votes.length})`,
        toplist: 'Toplijst',
    };

    return (
        <main className="admin">
            <div className="admin-head">
                <h1>Dashboard</h1>
                <button type="button" className="button-ghost" disabled={busy} onClick={() => run()}>Vernieuwen</button>
                {state && <button type="button" className="button-ghost" disabled={busy} onClick={logout}>Uitloggen</button>}
            </div>
            <p className="is-error" role="alert">{error}</p>
            <p role="status">{message}</p>
            {!state && !error && <p role="status">Laden…</p>}
            {state && (
                <>
                    <nav className="admin-tools" aria-label="Dashboard">
                        {Object.entries(tabs).map(([key, label]) => (
                            <button key={key} type="button" className={`button-ghost ${tab === key ? 'is-active' : ''}`}
                                    aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>{label}</button>
                        ))}
                    </nav>
                    <h2 ref={headingRef} tabIndex={-1}>{tabs[tab]}</h2>
                    {tab === 'toplist'
                        ? <TopList state={state} pending={countOf('pending')} draft={draft} setDraft={setDraft} act={act} busy={busy} />
                        : <Votes votes={state.votes} filter={tab} act={act} busy={busy} />}
                    {tab === 'toplist' && <SpotifyPlaylist state={state} hasDraft={!!draft} act={act} busy={busy} />}
                    {state.closed && (
                        <button type="button" className="button-ghost mt-10" disabled={busy} onClick={cleanup}>Controlegegevens verwijderen</button>
                    )}
                </>
            )}
        </main>
    );
}

export default Dashboard;
