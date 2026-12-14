'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW0002 = require('../../lib/rules/PW0002.js');

/**
 * A widget adapter with the given package.json engines and io-package.json common additions.
 *
 * @param {unknown} engines
 * @param {Record<string, unknown>} [common]
 */
function widget(engines, common = { onlyWWW: true }) {
    const base = adapter();
    return adapter({
        'package.json': { ...base['package.json'], engines },
        'io-package.json': { ...base['io-package.json'], common: { ...base['io-package.json'].common, ...common } },
    });
}

test('PW0002 reports a widget adapter that allows Node.js below 22', () => {
    for (const node of ['>=20', '^20 || ^22', '>=18.0.0', '>=21.9.9', '*']) {
        const findings = check(PW0002, widget({ node }));
        assert.strictEqual(findings.length, 1, node);
        assert.strictEqual(findings[0].file, 'package.json');
        assert.match(findings[0].message, /onlyWWW/);
    }
});

test('PW0002 accepts 22 and later, a missing or unparseable clause and adapters with a process', () => {
    for (const node of ['>=22', '>= 22.12', '>=24.5.0', '^22.0.0']) {
        assert.deepStrictEqual(check(PW0002, widget({ node })), [], node);
    }
    assert.deepStrictEqual(check(PW0002, widget(undefined)), []);
    assert.deepStrictEqual(check(PW0002, widget({})), []);
    assert.deepStrictEqual(check(PW0002, widget({ node: 'not a range' })), []);
    assert.deepStrictEqual(check(PW0002, widget({ node: 20 })), []);
    // RepoChecker itself checks engines when onlyWWW is not set
    assert.deepStrictEqual(check(PW0002, widget({ node: '>=20' }, { onlyWWW: false })), []);
    assert.deepStrictEqual(check(PW0002, widget({ node: '>=20' }, {})), []);
});
