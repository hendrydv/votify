# Caravan Top 100

Stemsite voor de Caravan Top 100. De site is gemaakt met React. De serverfuncties in `api/` draaien op Vercel, en de stemmen staan in Firebase Realtime Database.

## Lokaal proberen

```bash
npm install
npm run demo
```

Open daarna http://localhost:3100. Het dashboard staat op `/dashboard`, en het demowachtwoord zie je in de terminal. Dat verandert bij elke start. De demo gebruikt nepnummers en bewaart alles in het geheugen. Je echte database en Spotify worden niet gebruikt. `npm start` start alleen de voorkant, dus zonder stemmen en zoeken.

Servertests: `npm test`

## Instellingen in Vercel

Vul deze waarden alleen in bij Vercel, en gebruik nooit het voorvoegsel `REACT_APP_`. Zet ze niet in git.

| Naam | Waarde |
|---|---|
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | Gegevens van de Spotify-app, met een **nieuwe** secret |
| `FIREBASE_SERVICE_ACCOUNT` | De volledige JSON van een Firebase-serviceaccount |
| `FIREBASE_DATABASE_URL` | De URL van de Realtime Database |
| `APP_SECRET` | Minstens 32 willekeurige tekens. Wijzig deze niet tijdens een editie: dan herkent de site stemmers en eerdere stemmen niet meer, en worden gekozen nummers ongeldig. |
| `ADMIN_PASSWORD` | Een uniek wachtwoord voor het dashboard. Dit mag niet leeg zijn. |
| `EDITION` | `2026` |
| `VOTING_CLOSES_AT` | Bijvoorbeeld `2026-12-26T23:59:59+01:00`. Vermeld altijd de tijdzone. Zonder geldige waarde is stemmen gesloten. |

De site vertrouwt voor het IP-adres op een header van Vercel. Bij een andere host, of met bijvoorbeeld Cloudflare ervoor, moet je `getIp` in `server/index.js` eerst controleren.

## Voor livegang

1. Stel in de Vercel-firewall een limiet per IP-adres in voor paden die beginnen met `/api/`. Hobby heeft één zo'n regel, en die beperkt dan zoeken, stemmen en beheer samen. Zo kan een script minder snel de Spotify-limiet opmaken of de database vullen. Kies een ruime limiet en test die, want mensen op dezelfde wifi delen vaak een IP-adres. Wie over de limiet gaat, kan tijdelijk niet zoeken of stemmen.
2. Maak een nieuwe Spotify-secret aan en zet die alleen in Vercel. Controleer of Spotify-zoeken werkt: in development mode moet de eigenaar van de app Premium hebben en houden, anders werkt de app niet meer. Voeg ook het officiële Spotify-logo toe bij de nummers en hoezen, want dat vragen de regels van Spotify.
3. Test eerst online met een **apart** Firebase-project en eigen geheimen. Een andere `EDITION` in dezelfde database is geen veilige testomgeving. Test op een echte iPhone en Android, met wifi en mobiel internet, in incognito en in de browsers van Facebook en Instagram. Vergelijk vooral gewone en privétabbladen in Safari, ook op iPad en Mac, en in Firefox. Test ook het dashboard met het verwachte aantal stemmen. Stuur ook een verzoek met een vervalste `x-forwarded-for` en controleer dat de server die waarde niet gebruikt.
4. Controleer de datums en of je de banner met zenderlogo's van anderen wilt gebruiken.
5. Maak een export van de database en bewaar de huidige regels. Controleer ook of andere apps de database gebruiken.
6. Sluit de oude site af, publiceer `database.rules.json` in Firebase en zet daarna de nieuwe site live. Deze regels blokkeren alle directe toegang tot de **hele** database. De server werkt met een serviceaccount en heeft wel toegang.
7. Controleer of directe toegang tot de database en beheer zonder login worden geweigerd.

Gaat er iets mis? Haal dan `VOTING_CLOSES_AT` weg en zet de site opnieuw online. Stemmen is dan gesloten. Zet de oude site en databaseregels niet terug.

Verwijder na de uitslag de controlegegevens in het dashboard. Dat gaat niet vanzelf. Als je daarna opnieuw inlogt, wordt er weer een hash van je IP-adres opgeslagen om inlogpogingen te tellen. Log daarna dus niet meer in, of verwijder de gegevens opnieuw.

## Spotify-playlist maken

Vanuit het dashboard kan de opgeslagen Top 100 in het Spotify-account van iemand anders worden gezet. Je hebt daarvoor geen inloggegevens van die persoon nodig.

1. Open je app in het [Spotify-dashboard](https://developer.spotify.com/dashboard). Voeg bij de instellingen deze **Redirect URI** toe, met je eigen domein: `https://<domein>/api/callback`. Het adres moet precies kloppen.
2. Voeg bij **User Management** de naam en het e-mailadres van het Spotify-account toe. In development mode kunnen maximaal 5 gebruikers inloggen.
3. Controleer de toplijst, maak in het dashboard onder **Toplijst** een link en stuur die alleen naar die persoon. De link werkt 7 dagen en kan één playlist maken.
4. Die persoon opent de link, logt in bij Spotify en geeft toestemming.

De site gebruikt de toegang tot het Spotify-account één keer en bewaart die niet. Pas voor een nieuwe editie ook `server/playlist-cover.jpg` aan. De afbeelding mag na omzetting naar Base64 maximaal 256 KB groot zijn.

## Bekende beperkingen

- **Dubbele versies:** de toplijst telt versies van hetzelfde nummer samen, met één stem per persoon. De titel mag één letter verschillen (vanaf 10 tekens) en de ene artiestennaam moet in de andere zitten. Toevoegingen tussen haakjes of na ` - ` tellen niet mee. Covers blijven apart.
- **Dashboard:** het laadt alle stemmen in één keer en Vercel staat maximaal 4,5 MB per antwoord toe. Er is nog geen limiet op het totale aantal stemmen. Verwacht je er meer dan ongeveer 1.000, of zie je misbruik, voeg dan eerst pagina's toe.
- **Storing bij Firebase:** een stem kan na een foutmelding toch nog worden opgeslagen, ook na sluitingstijd. Controleer na een storing of de toplijst nog klopt en of er nieuwe controlegegevens zijn bijgekomen.
