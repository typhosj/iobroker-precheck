'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { germanWords, isGerman } = require('../lib/german.js');

test('isGerman finds typical log and UI texts', () => {
    for (const text of [
        'Verbindung fehlgeschlagen',
        'Gerät nicht erreichbar',
        'Fehler beim Abrufen der Daten: ${}',
        'Das Gerät ist offline',
        'Keine Antwort vom Gerät',
        'Wert wurde gesetzt',
    ]) {
        assert.ok(isGerman(text), text);
    }
});

test('isGerman ignores English, single words, placeholders and names with umlauts', () => {
    for (const text of [
        'Connection failed',
        'Device %s is not reachable',
        'Fehler',
        '${} ${}',
        'Küche',
        'Light in Küche switched on',
        'The MIT license applies',
        'Devices will die without power',
        'Updated über-cool firmware',
        '',
    ]) {
        assert.ok(!isGerman(text), text);
    }
});

test('germanWords matches whole words, ignores case and honours minWords', () => {
    assert.deepStrictEqual(germanWords('Nicht verbunden. FEHLER!'), ['nicht', 'fehler', 'verbunden']);
    assert.deepStrictEqual(germanWords('Fehlerbehandlung aktiv'), []);
    assert.deepStrictEqual(germanWords('passwort'), []);
    assert.deepStrictEqual(germanWords('passwort', 1), ['passwort']);
    assert.deepStrictEqual(germanWords('geraet', 1), ['gerät']);
});
