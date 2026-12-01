import React, { useEffect, useState } from 'react';
import banner from '../Assets/banner-2026.webp';
import mobileBanner from '../Assets/banner-mobile-2026.webp';
import RoadScene from './RoadScene';

function Hero({ children }) {
    const [paused, setPaused] = useState(false);

    useEffect(() => {
        document.documentElement.classList.toggle('motion-paused', paused);
        return () => document.documentElement.classList.remove('motion-paused');
    }, [paused]);

    return (
        <header className="hero">
            {/* Mobiel krijgt een uitsnede, omdat de tekst op de hele banner daar te klein is. */}
            <picture>
                <source media="(min-width: 700px)" srcSet={banner} width="1600" height="900" />
                <img className="hero-image" src={mobileBanner} width="1200" height="636" fetchpriority="high"
                     alt="Autoradio afgestemd op de Caravan Top 100 van 2026, met Piano Man van Harmen en Monica" />
            </picture>
            <button type="button" className="motion-toggle" onClick={() => setPaused(!paused)}
                    aria-label={paused ? 'Animatie afspelen' : 'Animatie pauzeren'}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
                    <path d={paused ? 'M7 4l13 8-13 8z' : 'M6 4h4v16H6zM14 4h4v16h-4z'} />
                </svg>
            </button>
            <div className="hero-copy">{children}</div>
            <RoadScene />
        </header>
    );
}

export default Hero;
