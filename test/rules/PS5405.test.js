'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PS5405 = require('../../lib/rules/PS5405.js');

test('PS5405 reports dynamic ids in a file without sanitising', () => {
    const main = [
        'for (const d of devices) {',
        '    await this.setObjectNotExistsAsync(`devices.${d.name}`, obj);',
        "    await this.extendObjectAsync('tags.' + mac, obj);",
        '}',
        '',
    ].join('\n');
    const findings = check(PS5405, adapter({ 'main.js': main }));
    assert.deepStrictEqual(
        findings.map(f => `${f.file}:${f.line}`),
        ['main.js:2'],
    );
});

test('PS5405 accepts sanitising, fixed ids and ids in variables', () => {
    const forbidden = "const id = name.replace(this.FORBIDDEN_CHARS, '_');\nawait this.setObjectAsync(`x.${id}`, o);\n";
    assert.deepStrictEqual(check(PS5405, adapter({ 'main.js': forbidden })), []);
    const whitelist =
        "const key = n => n.replace(/[^a-z0-9_-]/gi, '_');\nawait this.setObjectAsync(`x.${key(n)}`, o);\n";
    assert.deepStrictEqual(check(PS5405, adapter({ 'main.js': whitelist })), []);
    const fixed =
        "await this.setObjectAsync('info.connection', o);\nawait this.setObjectAsync(id, o);\nawait this.setObjectAsync(`info.connection`, o);\n";
    assert.deepStrictEqual(check(PS5405, adapter({ 'main.js': fixed })), []);
});
