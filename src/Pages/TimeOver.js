import React, { useEffect, useRef } from 'react';
import Archive from '../Component/Archive';
import Footer from '../Component/Footer';
import Hero from '../Component/Hero';

function TimeOver({ closedWhileVoting }) {
    const titleRef = useRef(null);

    useEffect(() => {
        if (!closedWhileVoting) return;
        window.scrollTo({ top: 0, behavior: 'instant' });
        titleRef.current.focus({ preventScroll: true });
    }, [closedWhileVoting]);

    return (
        <>
            <Hero>
                <h1 ref={titleRef} tabIndex={-1}>De stembussen zijn gesloten!</h1>
                {closedWhileVoting && <p>Je laatste wijziging is niet opgeslagen. Een lijst die je eerder hebt verstuurd, blijft bewaard.</p>}
                <p>De uitslag hoor je op 31 december bij het carbidschieten in Feankleaster.</p>
            </Hero>
            <main><Archive /></main>
            <Footer />
        </>
    );
}

export default TimeOver;
