const { cert, getApps, initializeApp } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');

function serviceAccount(env) {
    try {
        return JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
    } catch {
        // De oorspronkelijke fout kan een deel van de sleutel bevatten.
        throw new Error('FIREBASE_SERVICE_ACCOUNT ontbreekt of is geen geldige JSON');
    }
}

module.exports = function createStore(env) {
    // Pas verbinden bij gebruik, zodat een ontbrekende instelling een nette foutmelding geeft.
    const ref = (path) => {
        if (!getApps().length) {
            initializeApp({
                credential: cert(serviceAccount(env)),
                databaseURL: env.FIREBASE_DATABASE_URL,
            });
        }
        return getDatabase().ref(path);
    };

    return {
        get: async (path) => (await ref(path).get()).val(),
        update: (path, values) => ref(path).update(values),
        transaction: async (path, change) => (await ref(path).transaction(change)).snapshot.val(),
    };
};
