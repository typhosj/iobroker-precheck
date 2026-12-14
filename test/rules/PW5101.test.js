'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW5101 = require('../../lib/rules/PW5101.js');

const io = instanceObjects => ({ common: { name: 'demo' }, native: {}, instanceObjects });
const writable = { _id: 'control.power', type: 'state', common: { type: 'boolean', write: true } };

test('reports writable instanceObjects without any subscription', () => {
    const findings = check(PW5101, adapter({ 'io-package.json': io([writable]) }));
    assert.strictEqual(findings.length, 1);
    assert.strictEqual(findings[0].file, 'io-package.json');
    assert.match(findings[0].message, /instanceObjects: control\.power/);
});

test('an _id that is not a string is shown as (no _id)', () => {
    for (const _id of [undefined, null, 5, { toString: 1 }, ['a']]) {
        const findings = check(PW5101, adapter({ 'io-package.json': io([{ ...writable, _id }]) }));
        assert.strictEqual(findings.length, 1, JSON.stringify(_id));
        assert.match(findings[0].message, /instanceObjects: \(no _id\)/);
    }
    const empty = check(PW5101, adapter({ 'io-package.json': io([{ ...writable, _id: '' }]) }));
    assert.match(empty[0].message, /instanceObjects: [,)]/);
});

test('reports write: true in source with file and line', () => {
    const main = "'use strict';\nconst o = { type: 'state', common: { write: true } };\n";
    const findings = check(PW5101, adapter({ 'main.js': main }));
    assert.strictEqual(findings.length, 1);
    assert.strictEqual(findings[0].file, 'main.js');
    assert.strictEqual(findings[0].line, 2);
});

test('lists at most three places', () => {
    const main = 'a({ write: true });\nb({ write: true });\nc({ write: true });\nd({ write: true });\n';
    assert.match(check(PW5101, adapter({ 'main.js': main }))[0].message, /main\.js:3 and 1 more/);
});

test('any subscription call silences the rule', () => {
    for (const call of [
        'subscribeStates',
        'subscribeStatesAsync',
        'subscribeForeignStates',
        'subscribeForeignStatesAsync',
    ]) {
        const main = `this.${call}('*');\n`;
        assert.deepStrictEqual(
            check(PW5101, adapter({ 'io-package.json': io([writable]), 'main.js': main })),
            [],
            call,
        );
    }
});

test('no writable states, comments and strings do not count', () => {
    assert.deepStrictEqual(check(PW5101, adapter()), []);
    const main = "// write: true\nconst s = 'write: true';\n";
    assert.deepStrictEqual(check(PW5101, adapter({ 'main.js': main })), []);
    const readOnly = { _id: 'info.connection', type: 'state', common: { write: false } };
    assert.deepStrictEqual(check(PW5101, adapter({ 'io-package.json': io([readOnly]) })), []);
    assert.deepStrictEqual(check(PW5101, adapter({ 'io-package.json': '{' })), []);
});

test('a subscription mentioned only in a string does not count', () => {
    const main = 'const hint = \'call subscribeStates("*")\';\n';
    assert.strictEqual(check(PW5101, adapter({ 'io-package.json': io([writable]), 'main.js': main })).length, 1);
});
