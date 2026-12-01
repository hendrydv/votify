const createHandlers = require('./handlers');
const createSearch = require('./spotify');
const createStore = require('./store');

module.exports = createHandlers({
    store: createStore(process.env),
    searchTracks: createSearch({ env: process.env }),
    env: process.env,
    // Vercel overschrijft deze header, dus een bezoeker kan hem daar niet vervalsen.
    // Draai deze code niet zonder aanpassing bij een andere host of achter een proxy.
    getIp: (req) => (req.headers['x-forwarded-for'] || '').split(',')[0].trim(),
});
