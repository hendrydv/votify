const { test } = require('node:test');
const assert = require('node:assert/strict');

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function setup(options = {}) {
    const { createAutoSave } = await import('../src/Service/AutoSave.js');
    const sent = [];
    const saved = [];
    const errors = [];
    const saver = createAutoSave({
        enabled: true, delay: 10, retryDelay: 30,
        onSaved: (value) => saved.push(value),
        onError: (error) => errors.push(error),
        ...options,
        save: async (value) => {
            sent.push(value);
            await options.save?.(value, sent.length);
        },
    });
    return { saver, sent, saved, errors };
}

test('snelle wijzigingen worden samen opgeslagen, met alleen de nieuwste lijst', async () => {
    const { saver, sent, saved } = await setup();
    ['a', 'ab', 'abc'].forEach((list) => saver.change(list));
    await wait(40);
    assert.deepEqual(sent, ['abc']);
    assert.deepEqual(saved, ['abc']);
});

test('er loopt maar één verzoek tegelijk en de nieuwste lijst komt als laatste', async () => {
    let active = 0;
    let most = 0;
    const { saver, sent } = await setup({
        save: async () => {
            active += 1;
            most = Math.max(most, active);
            await wait(25);
            active -= 1;
        },
    });
    saver.change('a');
    await wait(15);
    saver.change('ab');
    saver.change('abc');
    assert.equal(await saver.flush(), true);
    assert.deepEqual(sent, ['a', 'abc']);
    assert.equal(most, 1);
});

test('na een storing wordt dezelfde lijst vanzelf opnieuw opgeslagen', async () => {
    const { saver, sent, saved, errors } = await setup({
        save: async (value, attempt) => { if (attempt === 1) throw new Error('geen verbinding'); },
    });
    saver.change('a');
    await wait(80);
    assert.deepEqual(sent, ['a', 'a']);
    assert.equal(errors.length, 1);
    assert.deepEqual(saved, ['a']);
});

test('een geweigerde lijst wordt niet herhaald, maar een nieuwe wijziging wel opgeslagen', async () => {
    const { saver, sent, saved } = await setup({
        save: async (value) => {
            await wait(20);
            if (value === 'fout') throw Object.assign(new Error('ongeldig'), { status: 400 });
        },
    });
    saver.change('fout');
    await wait(15);
    saver.change('goed');
    await wait(90);
    assert.deepEqual(sent, ['fout', 'goed']);
    assert.deepEqual(saved, ['goed']);

    saver.change('fout');
    await wait(90);
    assert.equal(sent.length, 3);
});

test('Klaar slaat meteen op en meldt of dat is gelukt', async () => {
    const good = await setup({ delay: 5000 });
    good.saver.change('a');
    assert.equal(await good.saver.flush(), true);
    assert.deepEqual(good.sent, ['a']);

    const bad = await setup({ save: async () => { throw Object.assign(new Error(), { status: 400 }); } });
    bad.saver.change('a');
    assert.equal(await bad.saver.flush(), false);
});

test('een lege lijst annuleert een wachtende wijziging', async () => {
    const { saver, sent } = await setup();
    saver.change('a');
    saver.change(null);
    await wait(30);
    assert.deepEqual(sent, []);
});

test('bij het verlaten wordt de nieuwste lijst direct verstuurd, één keer', async () => {
    const { saver, sent } = await setup({ delay: 5000, save: () => wait(20) });
    saver.change('a');
    saver.leave();
    saver.leave();
    assert.deepEqual(sent, ['a']);
    saver.change('ab');
    saver.leave();
    saver.leave();
    assert.deepEqual(sent, ['a', 'ab']);
    await wait(60);
    assert.equal(sent.at(-1), 'ab');
});

test('zonder cookies wordt alleen na een klik op de knop opgeslagen', async () => {
    const { saver, sent } = await setup({ enabled: false, save: async () => { throw new Error('storing'); } });
    saver.change('a');
    saver.leave();
    await wait(30);
    assert.deepEqual(sent, []);
    assert.equal(await saver.flush(), false);
    await wait(60);
    assert.deepEqual(sent, ['a']);
});
