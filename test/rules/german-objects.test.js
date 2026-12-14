'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW5202 = require('../../lib/rules/PW5202.js');
const PW1101 = require('../../lib/rules/PW1101.js');

const withIo = (instanceObjects, native = {}) => {
    const base = adapter();
    return adapter({ 'io-package.json': { ...base['io-package.json'], native, instanceObjects } });
};

test('PW5202 reports German names, descriptions and state texts in the source', () => {
    const main = [
        "const a = { name: 'Gerät nicht erreichbar', type: 'boolean' };",
        "const b = { desc: 'Wert wurde gesetzt' };",
        "const c = { name: { en: 'Letzte Verbindung zum Gerät', de: 'Letzte Verbindung zum Gerät' } };",
        "const d = { states: { 0: 'Gerät aus', 1: 'Gerät ist an' } };",
        "const e = { states: '0:Keine Verbindung;1:Verbindung aktiv' };",
        '',
    ].join('\n');
    assert.deepStrictEqual(
        check(PW5202, adapter({ 'main.js': main })).map(f => f.line),
        [1, 2, 3, 4, 4, 5],
    );
});

test('PW5202 accepts English texts and German translations', () => {
    const main = [
        "const a = { name: 'Device not reachable', type: 'boolean' };",
        "const b = { name: { en: 'Last connection', de: 'Letzte Verbindung zum Gerät' } };",
        "const c = { states: { 0: 'off', 1: 'on' } };",
        "const d = { label: 'Verbindung fehlgeschlagen' };",
        '',
    ].join('\n');
    assert.deepStrictEqual(check(PW5202, adapter({ 'main.js': main })), []);
});

test('PW5202 reports German texts in instanceObjects', () => {
    const findings = check(
        PW5202,
        withIo([
            { _id: 'a', type: 'state', common: { name: 'Gerät nicht erreichbar', role: 'indicator' } },
            { _id: 'b', type: 'state', common: { name: { en: 'Status', de: 'Status' }, desc: 'Wert wurde gesetzt' } },
            {
                _id: 'c',
                type: 'state',
                common: { name: 'Mode', states: { 0: 'Keine Verbindung', 1: 'Verbindung wird aufgebaut' } },
            },
            { _id: 'd', type: 'state', common: { name: 'Mode', states: '0:Keine Verbindung;1:Verbindung aktiv' } },
            null,
            { _id: 'e', common: 'x' },
        ]),
    );
    assert.deepStrictEqual(
        findings.map(f => f.file),
        ['io-package.json', 'io-package.json', 'io-package.json', 'io-package.json', 'io-package.json'],
    );
    assert.ok(findings.every(f => typeof f.line === 'number'));
});

test('PW1101 reports German native keys', () => {
    const findings = check(PW1101, withIo([], { pollInterval: 60, geraetPasswort: '', abfrageIntervall: 5, ip: '' }));
    assert.deepStrictEqual(
        findings.map(f => f.message.match(/"(\w+)"/)[1]),
        ['geraetPasswort'],
    );
    assert.deepStrictEqual(check(PW1101, withIo([], { benutzer: '', wertMin: 0 })).length, 2);
    assert.deepStrictEqual(check(PW1101, withIo([], { user: '', password: '' })), []);
    assert.deepStrictEqual(check(PW1101, withIo([], 'x')), []);
});
