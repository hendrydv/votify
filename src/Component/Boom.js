import React, { useEffect, useRef } from 'react';
import Ball from './Ball';
import { Socials } from './Footer';

const CONFETTI = Array.from({ length: 44 }, (_, i) => ({
    '--x': `${Math.cos(i * 2.4) * (90 + (i % 7) * 34)}px`,
    '--y': `${Math.sin(i * 2.4) * (80 + (i % 5) * 38) - 90}px`,
    '--turn': `${(i % 9) * 110}deg`,
    '--color': ['#f56cb0', '#ffffff', '#ea2117', '#ffb27a', '#b77ae0'][i % 5],
}));

function Boom({ open, onClose }) {
    const dialogRef = useRef(null);

    useEffect(() => {
        if (!open) return;
        dialogRef.current.showModal();
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate?.([40, 500, 180]);
    }, [open]);

    return (
        <dialog ref={dialogRef} className="boom" onClose={onClose} aria-labelledby="boom-title" aria-describedby="boom-text">
            {open && (
                <>
                    <div className="boom-stage" aria-hidden="true">
                        <i className="boom-blast" /><i className="boom-ring" />
                        {CONFETTI.map((style, i) => <i key={i} className="confetti" style={style} />)}
                        <svg viewBox="0 0 320 170">
                            <path d="M20 154H300" stroke="#f56cb0" strokeWidth="4" strokeLinecap="round" />
                            <g className="churn">
                                <path d="M70 152 l18-30 M150 152 l-10-36" stroke="#12061b" strokeWidth="9" strokeLinecap="round" />
                                <g transform="rotate(-24 110 110)" stroke="#12061b" strokeWidth="5" strokeLinejoin="round">
                                    <path d="M54 82 H136 Q150 84 158 94 H186 V126 H158 Q150 136 136 138 H54 Q46 110 54 82Z" fill="#d9d3e3" />
                                    <path d="M76 84V136M126 84V136" fill="none" />
                                    <path d="M92 82 V70 H116 V82" fill="none" />
                                    <Ball className="churn-ball" x={206} y={110} size={23} />
                                </g>
                            </g>
                        </svg>
                    </div>
                    <h2 id="boom-title">Boem!</h2>
                    <p className="boom-lead" id="boom-text">Je stem is ontvangen.</p>
                    <p>Toch nog een beter nummer bedacht? Zolang het stemmen open is, kun je je lijst in deze browser aanpassen.</p>
                    <button type="button" className="button" onClick={() => dialogRef.current.close()}>Terug naar mijn lijst</button>
                    <Socials />
                </>
            )}
        </dialog>
    );
}

export default Boom;
