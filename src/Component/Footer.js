import React from 'react';
import FacebookSVG from '../Assets/facebookSVG';
import InstagramSVG from '../Assets/instagramSVG';

export function Socials() {
    return (
        <div className="socials">
            <a href="https://www.instagram.com/caravankz.nl/" target="_blank" rel="noreferrer">
                <span aria-hidden="true"><InstagramSVG color="currentColor" size="34px" /></span>
                <span><b>Instagram</b>@caravankz.nl</span>
            </a>
            <a href="https://www.facebook.com/carbidploegfeankleaster" target="_blank" rel="noreferrer">
                <span aria-hidden="true"><FacebookSVG color="currentColor" size="34px" /></span>
                <span><b>Facebook</b>Carbidploeg Feankleaster</span>
            </a>
        </div>
    );
}

function Footer() {
    return (
        <footer className="section footer">
            <h2>Meer bekijken</h2>
            <Socials />
        </footer>
    );
}

export default Footer;
