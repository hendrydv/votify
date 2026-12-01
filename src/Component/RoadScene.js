import React from 'react';
import Ball from './Ball';

const COPIES = [0, 1, 2];

const Bonfire = ({ x }) => (
    <g transform={`translate(${x} 176)`}>
        <defs>
            <radialGradient id="fire-glow">
                <stop stopColor="#ffd08a" stopOpacity=".9" />
                <stop offset="1" stopColor="#ff7a3d" stopOpacity="0" />
            </radialGradient>
        </defs>
        <circle className="fire-glow" cy="-70" r="105" fill="url(#fire-glow)" />
        <path className="flame" d="M-44 -34 Q-58 -74 -30 -96 Q-30 -76 -18 -72 Q-24 -112 6 -138 Q2 -106 20 -90 Q28 -98 26 -112 Q56 -78 44 -34Z" fill="#ea2117" />
        <path className="flame flame-2" d="M-32 -34 Q-40 -64 -22 -78 Q-20 -64 -10 -60 Q-14 -90 6 -110 Q4 -82 18 -70 Q22 -76 22 -84 Q40 -60 32 -34Z" fill="#ff8a3d" />
        <path className="flame flame-3" d="M-20 -34 Q-24 -56 -8 -66 Q-4 -76 4 -86 Q4 -66 14 -58 Q24 -48 18 -34Z" fill="#ffe9a8" />
        <g fill="#ffd08a">
            {[-26, -8, 12, 30].map((sparkX, i) => (
                <circle key={sparkX} className="spark" cx={sparkX} cy="-88" r="2.5" style={{ '--delay': `${i * -0.7}s` }} />
            ))}
        </g>
        <path d="M-64 10 L-34 -40 L-10 -54 L12 -46 L36 -40 L64 10Z" fill="#2a1038" />
        <g stroke="#8f4a32" strokeWidth="6" strokeLinecap="round">
            <path d="M-52 4 L8 -54M-30 6 L34 -44M54 4 L-14 -52M30 6 L-36 -36" />
            <path d="M-56 -6 H52M-42 -24 H42" stroke="#c0693f" strokeWidth="5" />
        </g>
    </g>
);

// Elke rij beweegt als één groep, zodat dit ook op oudere telefoons licht blijft.
const Crowd = ({ y, start, count, color, className }) => (
    <g className={className} fill={color} stroke={color} strokeWidth="3" strokeLinecap="round">
        {Array.from({ length: count }, (_, i) => (
            <g key={i} transform={`translate(${start + i * 11} ${y + ((i * 5) % 4)})`}>
                <circle cy="-7" r="3" strokeWidth="1" />
                <path d="M-3 30 V1 Q0 -3 3 1 V30Z" />
                {i % 3 === 0 && <path d="M3 1 L7 -13" />}
                {i % 4 === 1 && <path d="M-3 1 L-7 -12M3 1 L7 -12" />}
            </g>
        ))}
    </g>
);

const PartyTent = ({ x }) => (
    <g transform={`translate(${x} 165)`}>
        <path d="M-100 14 V-58 H100 V14Z" fill="#e6d8ea" />
        <path d="M-84 14 V-58 H84 V14Z" fill="#ffc27d" />
        <path d="M42 -20 H84 V14 H42Z" fill="#8a4259" />
        <g transform="translate(62 -20) scale(.7)">
            <g className="jam">
                <Person x={0} color="#f56cb0"><path d="M-5 -27 L-13 -28 L-10 -35M5 -27 L14 -37" /></Person>
            </g>
        </g>
        <Crowd className="crowd" y={-27} start={-78} count={11} color="#8a4259" />
        <Crowd className="crowd crowd-2" y={-14} start={-78} count={15} color="#4e1e63" />
        <path d="M-110 -56 L-78 -94 H78 L110 -56Z" fill="#f7eef8" />
        <path d="M-39 -94 L-55 -56M0 -94 V-56M39 -94 L55 -56" stroke="#e0cfe6" strokeWidth="2" />
        <path d="M-110 -56 H110 V-50 H-110Z" fill="#d9c5e0" />
        {[-88, -53, -18, 18, 53, 88].map((lightX, i) => (
            <circle key={lightX} className="party-light" cx={lightX} cy="-48" r="2.5" fill="#fff0a8" style={{ '--delay': `${i * -0.4}s` }} />
        ))}
        <g className="notes" fill="#fff" fontSize="18"><text x="40" y="-98">♫</text><text x="66" y="-98">♪</text><text x="54" y="-98">♫</text></g>
    </g>
);

const Village = () => (
    <svg width="1600" height="220" viewBox="0 0 1600 220" fill="#4e1e63">
        <path d="M0 190 Q200 172 400 188 T800 188 T1200 188 T1600 190 V220 H0Z" />
        <path d="M214 96 L232 66 L250 96 V194 H214Z M250 150 L264 120 H330 L344 150 V194 H250Z" />
        <path d="M606 150 L632 120 L658 150 V194 H606Z M656 158 L666 142 H716 V194 H656Z M694 194 L734 108 H856 L902 194Z" />
        <g fill="#ffd08a">
            <path d="M228 108h8v14h-8zM274 160h9v16h-9zM298 160h9v16h-9zM618 160h9v12h-9zM638 160h9v12h-9zM676 166h9v10h-9z" />
        </g>
        {[[90, 160, 26], [122, 168, 20], [560, 168, 20], [950, 162, 28], [984, 170, 20], [1390, 160, 27], [1424, 168, 21], [1520, 170, 18]].map(([x, y, r]) => (
            <g key={x}><circle cx={x} cy={y} r={r} /><path d={`M${x - 2} ${y}h4v36h-4z`} /></g>
        ))}
        <Bonfire x={460} />
        <PartyTent x={1130} />
    </svg>
);

const Sheep = ({ x }) => (
    <g transform={`translate(${x} 24)`}>
        <path d="M12 26v16M20 26v16M36 26v16M44 26v16" stroke="#12061b" strokeWidth="3" />
        <path d="M8 24a9 9 0 0 1 2-15 11 11 0 0 1 17-5 11 11 0 0 1 17 4 9 9 0 0 1 3 16 9 9 0 0 1-13 5 10 10 0 0 1-14 0 8 8 0 0 1-12-5Z" fill="#fff" />
        <ellipse cx="52" cy="13" rx="8" ry="6" fill="#12061b" />
        <path d="M46 9l-6-3 3 7z" fill="#12061b" />
    </g>
);

const Person = ({ x, color, children }) => (
    <g transform={`translate(${x} 0)`} stroke="#12061b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M0 -14 L-5 0M0 -14 L5 0" strokeWidth="4" />
        <path d="M-5 -29 H5 L6 -13 H-6Z" fill={color} strokeWidth="2" />
        <circle cy="-36" r="6" fill="#ffd9b8" strokeWidth="2" />
        <path d="M-6 -38 Q0 -47 6 -38Z" fill={color} strokeWidth="2" />
        {children}
    </g>
);

// Handen op de oren.
const CoveredEars = () => <path d="M-5 -27 L-12 -31 L-6 -36M5 -27 L12 -31 L6 -36" />;

const Shot = () => (
    <>
        <g className="shot-smoke" fill="#fff">
            <circle cx="46" r="10" /><circle cx="58" cy="-8" r="8" /><circle cx="60" cy="8" r="9" />
        </g>
        <g className="shot-blast">
            <path d="M34 0 L44 -18 L52 -9 L68 -15 L63 -4 L80 0 L63 5 L68 16 L52 9 L44 18Z" fill="#ea2117" />
            <path d="M36 0 L46 -9 L53 -4 L66 0 L53 5 L46 9Z" fill="#ffe9a8" />
        </g>
        <Ball className="shot-ball" x={40} y={0} size={10} />
    </>
);

const Carbide = ({ x, y, delay }) => (
    <g transform={`translate(${x} ${y})`} style={{ '--delay': delay }}>
        <Person x={-104} color="#f56cb0"><CoveredEars /></Person>
        <Person x={-82} color="#ffd08a"><CoveredEars /></Person>
        <Person x={-58} color="#ea2117">
            <path d="M5 -26 L18 -18 L23 -20" />
            <circle cx="24" cy="-21" r="3.5" fill="#ffd08a" stroke="none" />
        </Person>
        <path d="M6 -24 L16 0M6 -24 L0 0" stroke="#12061b" strokeWidth="4" strokeLinecap="round" />
        <g transform="translate(0 -24) rotate(-32)">
            <Shot />
            <g className="shot-churn">
                <path d="M-34 -12 H8 Q15 -11 19 -7 H32 V7 H19 Q15 11 8 12 H-34 Q-38 0 -34 -12Z" fill="#d9d3e3" stroke="#12061b" strokeWidth="3" strokeLinejoin="round" />
                <path d="M-24 -12V12M2 -12V12" stroke="#12061b" strokeWidth="2" />
            </g>
        </g>
    </g>
);

const Dike = () => (
    <svg width="1600" height="90" viewBox="0 0 1600 90">
        <path d="M0 62 Q400 46 800 62 T1600 62 V90 H0Z" fill="#2a1038" />
        {Array.from({ length: 16 }, (_, i) => <path key={i} d={`M${i * 100 + 40} 38h5v34h-5z`} fill="#2a1038" />)}
        <path d="M0 46H1600M0 56H1600" stroke="#2a1038" strokeWidth="1.5" />
        <Carbide x={590} y={58} delay="-1.2s" /><Carbide x={1150} y={68} delay="-3s" />
        <Sheep x={160} /><Sheep x={255} /><Sheep x={870} /><Sheep x={1290} />
    </svg>
);

const Wheel = ({ x }) => (
    <g transform={`translate(${x} 128)`}>
        <g className="wheel">
            <circle r="17" fill="#12061b" />
            <circle r="9" fill="#fff" />
            <path d="M-9 0H9M0 -9V9" stroke="#4e1e63" strokeWidth="2.5" />
        </g>
    </g>
);

const Vehicle = () => (
    <svg className="vehicle" viewBox="0 0 520 150">
        <defs>
            <linearGradient id="beam"><stop stopColor="#ffe9a8" stopOpacity=".85" /><stop offset="1" stopColor="#ffe9a8" stopOpacity="0" /></linearGradient>
        </defs>
        <g className="notes" fill="#fff" fontSize="26"><text x="90" y="24">♪</text><text x="140" y="24">♫</text><text x="60" y="24">♪</text></g>
        <path d="M416 94 L520 80 V128 L416 106Z" fill="url(#beam)" />
        <path d="M196 122H246" stroke="#d9d3e3" strokeWidth="6" />
        <g className="caravan">
            <path d="M22 126 V62 Q22 30 56 30 H158 Q200 30 204 74 V126Z" fill="#fff" stroke="#12061b" strokeWidth="5" />
            <path d="M25 88H202V104H25Z" fill="#2fa84f" />
            <rect x="42" y="48" width="56" height="30" rx="7" fill="#ffd08a" stroke="#12061b" strokeWidth="4" />
            <path d="M120 124V56a8 8 0 0 1 8-8h22a8 8 0 0 1 8 8v68" fill="#fff" stroke="#12061b" strokeWidth="4" />
            <circle cx="150" cy="90" r="3" fill="#12061b" />
        </g>
        <g className="car">
            {/* De carrosserie komt hierna, zodat het kanon uit de voorruit steekt. */}
            <g transform="translate(356 66) rotate(-24) scale(1.2)" style={{ '--delay': '-4.2s' }}>
                <Shot />
                <g className="shot-churn" fill="#d9d3e3" stroke="#12061b" strokeWidth="3" strokeLinejoin="round">
                    <path d="M-20 -8 L25 -6 V6 L-20 8Z" />
                    <path d="M24 -9H32V9H24Z" />
                </g>
            </g>
            <path d="M238 122 V93 Q238 87 246 86 L262 84 L298 59 Q302 56 308 56 H330 Q336 56 340 60 L361 82 L412 86 Q422 87 422 96 V116 Q422 122 416 122Z" fill="#ff7417" stroke="#12061b" strokeWidth="5" strokeLinejoin="round" />
            <path d="M290 82 L309 63H329L346 82Z" fill="#ffd08a" stroke="#12061b" strokeWidth="3" strokeLinejoin="round" />
            <path d="M302 84V117H354V84" fill="none" stroke="#12061b" strokeWidth="2" />
            <text x="328" y="113" textAnchor="middle" fontSize="32" fill="#12061b" stroke="#fff" strokeWidth="3" paintOrder="stroke" style={{ fontFamily: 'var(--display)' }}>01</text>
            <path d="M241 93h6v11h-6z" fill="#ea2117" />
            <circle cx="414" cy="100" r="5" fill="#ffe9a8" />
            <path d="M424 92H431V120H424" fill="none" stroke="#12061b" strokeWidth="5" strokeLinejoin="round" />
        </g>
        <Wheel x={110} /><Wheel x={278} /><Wheel x={380} />
    </svg>
);

function RoadScene() {
    return (
        <div className="scene" aria-hidden="true">
            <div className="sun" />
            <div className="strip strip-village">{COPIES.map((copy) => <Village key={copy} />)}</div>
            <div className="strip strip-dike">{COPIES.map((copy) => <Dike key={copy} />)}</div>
            <div className="road" />
            <Vehicle />
        </div>
    );
}

export default RoadScene;
