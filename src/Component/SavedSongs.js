import React, { useEffect, useRef } from 'react';
import TrashSVG from '../Assets/trashSVG';
import SongRow from './SongRow';

export const MAX_SAVED_SONGS = 10;

function SavedSongs({ songs, onRemove, onPick }) {
    const listRef = useRef(null);
    const removedIndex = useRef(null);

    // De knop verdwijnt met het nummer. Ga daarom naar de volgende knop.
    useEffect(() => {
        if (removedIndex.current === null) return;
        const buttons = listRef.current.querySelectorAll('.song-remove');
        (buttons[removedIndex.current] || listRef.current.querySelector('.slot-next')).focus();
        removedIndex.current = null;
    }, [songs]);

    const remove = (song, index) => {
        removedIndex.current = index;
        onRemove(song);
    };

    return (
        <section className="panel" aria-labelledby="list-title">
            <h2 id="list-title">Jouw lijst</h2>
            <p className="hint">Kies 1 tot {MAX_SAVED_SONGS} nummers. De volgorde maakt niet uit.</p>
            <ol className="slots" ref={listRef}>
                {songs.map((song, index) => (
                    <li key={song.id} className="song slot">
                        <span className="slot-number" aria-hidden="true">{index + 1}</span>
                        <SongRow song={song}>
                            <button type="button" className="song-remove" onClick={() => remove(song, index)}
                                    aria-label={`${song.name} verwijderen`}>
                                <TrashSVG color="currentColor" size="22px" />
                            </button>
                        </SongRow>
                    </li>
                ))}
                {songs.length < MAX_SAVED_SONGS && (
                    <li>
                        <button type="button" className="slot-next" onClick={onPick}>
                            <span className="slot-number" aria-hidden="true">{songs.length + 1}</span>
                            + Kies een nummer
                        </button>
                    </li>
                )}
                {Array.from({ length: Math.max(0, MAX_SAVED_SONGS - songs.length - 1) }, (_, index) => (
                    <li key={index} className="slot-empty" aria-hidden="true">
                        <span className="slot-number">{songs.length + index + 2}</span>
                    </li>
                ))}
            </ol>
        </section>
    );
}

export default SavedSongs;
