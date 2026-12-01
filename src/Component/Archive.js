import React from 'react';

const EDITIONS = [
    { year: 2025, id: '6HmpjKn3YRlN05eKPij95h' },
    { year: 2024, id: '0oUbkZWCT4Wx4X57Uh3RHP' },
    { year: 2023, id: '6l7WNi7hdyQpzBWEzjgBFd' },
    { year: 2022, id: '2PtxWrsiO8yg59WiJ3Efu3' },
    { year: 2021, id: '79odFnaAQy2sMADiSGwC3u' },
];

function Archive() {
    return (
        <section className="section" aria-labelledby="archive-title">
            <h2 id="archive-title">Spoel even terug</h2>
            <p>Luister naar de vorige lijsten op Spotify, of doe er inspiratie op.</p>
            <ul className="tapes">
                {EDITIONS.map(({ year, id }) => (
                    <li key={year}>
                        <a className={`tape tape-${year}`} href={`https://open.spotify.com/playlist/${id}`} target="_blank"
                           rel="noreferrer" aria-label={`Caravan Top 100 van ${year} beluisteren op Spotify`}>
                            <span className="tape-label"><small>Caravan Top 100</small><b>{year}</b></span>
                            <span className="tape-window" aria-hidden="true"><i /><i /></span>
                            <span className="tape-play">Op Spotify ↗</span>
                        </a>
                    </li>
                ))}
            </ul>
        </section>
    );
}

export default Archive;
