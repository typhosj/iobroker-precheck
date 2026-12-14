'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW5201 = require('../../lib/rules/PW5201.js');
const PS0001 = require('../../lib/rules/PS0001.js');
const PW5601 = require('../../lib/rules/PW5601.js');

test('PW5201 reports German log messages', () => {
    const main = [
        "this.log.info('Verbindung fehlgeschlagen');",
        'adapter.log.warn(`Gerät ${id} nicht erreichbar`);',
        "log.error(\n    'Fehler beim Abrufen der Daten: ' + e);",
        '',
    ].join('\n');
    assert.deepStrictEqual(
        check(PW5201, adapter({ 'main.js': main })).map(f => f.line),
        [1, 2, 4],
    );
});

test('PW5201 ignores English logs, other arguments and other calls', () => {
    const main = [
        "this.log.info('Connection failed');",
        "this.log.info('State %s', 'Verbindung fehlgeschlagen');",
        "this.setState('info.text', 'Verbindung fehlgeschlagen');",
        "// this.log.info('Verbindung fehlgeschlagen');",
        'this.log.debug(`Light in ${room} switched on`);',
        '',
    ].join('\n');
    assert.deepStrictEqual(check(PW5201, adapter({ 'main.js': main })), []);
});

test('PS0001 reports a German package.json description', () => {
    const base = adapter();
    const pkg = description => adapter({ 'package.json': { ...base['package.json'], description } });
    assert.strictEqual(check(PS0001, pkg('Steuert die Geräte über das lokale Netzwerk')).length, 1);
    assert.deepStrictEqual(check(PS0001, pkg('Controls the devices over the local network')), []);
    assert.deepStrictEqual(check(PS0001, pkg(undefined)), []);
});

test('PW5601 reports German values in the English translation file at their line', () => {
    const en = '{\n    "Interval": "Interval",\n    "Device offline": "Gerät nicht erreichbar",\n    "x": 5\n}\n';
    const findings = check(PW5601, adapter({ 'admin/i18n/en.json': en }));
    assert.deepStrictEqual(
        findings.map(f => `${f.file}:${f.line}`),
        ['admin/i18n/en.json:3'],
    );
    const nested = { 'Device offline': 'Gerät nicht erreichbar' };
    assert.strictEqual(check(PW5601, adapter({ 'admin/i18n/en/translations.json': nested })).length, 1);
    assert.deepStrictEqual(check(PW5601, adapter({ 'admin/i18n/de.json': nested })), []);
    assert.deepStrictEqual(check(PW5601, adapter({ 'admin/i18n/en.json': '{ broken' })), []);
});
