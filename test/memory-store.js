// Zelfde interface als server/store.js, maar in het geheugen (voor tests en de lokale demo).
module.exports = function createMemoryStore() {
    const root = {};
    const parts = (path) => path.split('/');
    const read = (path) => parts(path).reduce((node, key) => node?.[key], root) ?? null;
    const write = (path, value) => {
        const keys = parts(path);
        const last = keys.pop();
        let node = root;
        for (const key of keys) node = node[key] ??= {};
        if (value === null) delete node[last];
        else if (value === undefined) throw new Error('Firebase accepteert geen undefined');
        else node[last] = structuredClone(value);
    };

    return {
        get: async (path) => structuredClone(read(path)),
        update: async (path, values) => {
            Object.entries(values).forEach(([key, value]) => write(`${path}/${key}`, value));
        },
        transaction: async (path, change) => {
            // Firebase probeert eerst null, ook als er al een waarde is. Bij undefined stopt de transactie.
            if (change(null) !== undefined) {
                const next = change(structuredClone(read(path)));
                if (next !== undefined) write(path, next);
            }
            return structuredClone(read(path));
        },
    };
};
