import React from 'react';

function SongRow({ song, children }) {
    return (
        <>
            {song.image
                ? <img className="cover" src={song.image} alt="" width="52" height="52" loading="lazy" />
                : <span className="cover cover-empty" aria-hidden="true">♪</span>}
            <div className="song-text">
                <strong>{song.name}</strong>
                <span>{song.artists.join(', ')}</span>
                <a href={`https://open.spotify.com/track/${song.id}`} target="_blank" rel="noreferrer"
                   aria-label={`${song.name} openen op Spotify`}>
                    Open op Spotify ↗
                </a>
            </div>
            {children}
        </>
    );
}

export default SongRow;
