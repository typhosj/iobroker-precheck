'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PS5203 = require('../../lib/rules/PS5203.js');

test('PS5203 reports a fixed German locale', () => {
    const main = [
        "const a = d.toLocaleString('de-DE');",
        'const b = d.toLocaleDateString("de", { day: "2-digit" });',
        'const c = new Intl.NumberFormat(`de-DE`).format(x);',
        "const e = d.toLocaleTimeString( 'de' );",
        '',
    ].join('\n');
    assert.deepStrictEqual(
        check(PS5203, adapter({ 'main.js': main })).map(f => f.line),
        [1, 2, 3, 4],
    );
});

test('PS5203 accepts other locales, variables and comments', () => {
    const main = [
        "const a = d.toLocaleString('en-US');",
        'const b = d.toLocaleString(this.language);',
        "// d.toLocaleString('de-DE')",
        'const c = \'d.toLocaleString("de-DE")\';',
        "const e = d.toLocaleString('de-AT');",
        '',
    ].join('\n');
    assert.deepStrictEqual(check(PS5203, adapter({ 'main.js': main })), []);
});
