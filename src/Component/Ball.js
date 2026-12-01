import React from 'react';

// De buitenste groep bepaalt de plek, zodat de CSS-animatie die niet overschrijft.
function Ball({ className, x, y, size }) {
    return (
        <g transform={`translate(${x} ${y}) scale(${size / 10})`}>
            <g className={className} stroke="#12061b" strokeLinejoin="round">
                <circle r="10" fill="#fff" strokeWidth="2" />
                <path d="M0 -4.5 L4.3 -1.4 L2.7 3.7 H-2.7 L-4.3 -1.4Z" fill="#12061b" strokeWidth="1" />
                <path d="M0 -4.5V-9M4.3 -1.4L8.6 -2.8M2.7 3.7L5.3 7.3M-2.7 3.7L-5.3 7.3M-4.3 -1.4L-8.6 -2.8" fill="none" strokeWidth="1.6" />
            </g>
        </g>
    );
}

export default Ball;
