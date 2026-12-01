import React from 'react';
import { MAX_SAVED_SONGS } from './SavedSongs';

function Tuner({ count }) {
    const left = MAX_SAVED_SONGS - count;
    let message = `Nog ${left} ${left === 1 ? 'plek' : 'plekken'} vrij`;
    if (count === 0) message = 'Zoek je eerste nummer';
    if (left === 0) message = 'Helemaal afgestemd!';

    return (
        <div className={`tuner ${left === 0 ? 'is-full' : ''}`} style={{ '--tuned': count / MAX_SAVED_SONGS }}>
            <div className="tuner-display">
                <div className="tuner-top">
                    <span>Caravan Top 100</span>
                    <span className="equalizer" aria-hidden="true">
                        {Array.from({ length: 9 }, (_, i) => <i key={i} style={{ '--i': i }} />)}
                    </span>
                    <strong>{message}</strong>
                </div>
                <div className="tuner-rail" aria-hidden="true">
                    {Array.from({ length: MAX_SAVED_SONGS + 1 }, (_, i) => (
                        <span key={i} className={i <= count ? 'is-on' : ''} style={{ left: `${(i / MAX_SAVED_SONGS) * 100}%` }}>{i}</span>
                    ))}
                    <i className="tuner-needle" />
                </div>
            </div>
            <div className="knob" aria-hidden="true"><i /></div>
        </div>
    );
}

export default Tuner;
