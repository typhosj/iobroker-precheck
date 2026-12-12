'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW1010 = require('../../lib/rules/PW1010.js');
const PW1011 = require('../../lib/rules/PW1011.js');
const { LANGUAGES } = require('../../lib/helpers.js');

const withTab = tab =>
    adapter({
        'io-package.json': { common: { name: 'demo', titleLang: { en: 'Demo Cloud' }, adminTab: tab }, native: {} },
    });
const allLanguages = text => Object.fromEntries(LANGUAGES.map(l => [l, text]));

test('without adminTab both rules are silent', () => {
    assert.deepStrictEqual(check(PW1010, adapter()), []);
    assert.deepStrictEqual(check(PW1011, adapter()), []);
    assert.deepStrictEqual(check(PW1010, { 'io-package.json': '{' }), []);
});

test('PW1010 accepts all 11 languages', () => {
    assert.deepStrictEqual(check(PW1010, withTab({ name: allLanguages('Demo') })), []);
});

test('PW1010 lists missing languages', () => {
    const findings = check(PW1010, withTab({ name: { en: 'Demo', de: 'Demo', ru: '' } }));
    assert.strictEqual(findings.length, 1);
    assert.match(findings[0].message, /missing translations for ru, pt, nl, fr, it, es, pl, uk, zh-cn/);
});

test('PW1010 reports a plain string or a missing name', () => {
    assert.match(check(PW1010, withTab({ name: 'Demo' }))[0].message, /not translated/);
    assert.match(check(PW1010, withTab({ link: 'x' }))[0].message, /not translated/);
});

test('PW1011 accepts the adapter name or the English title', () => {
    assert.deepStrictEqual(check(PW1011, withTab({ name: allLanguages('My DEMO tab') })), []);
    assert.deepStrictEqual(check(PW1011, withTab({ name: 'demo' })), []);
    assert.deepStrictEqual(check(PW1011, withTab({ name: { en: 'Demo-Cloud' } })), []);
});

test('PW1011 reports a name without the adapter name', () => {
    const findings = check(PW1011, withTab({ name: { en: 'Dashboard' } }));
    assert.strictEqual(findings.length, 1);
    assert.match(findings[0].message, /"Dashboard" does not contain the adapter name "demo"/);
});

test('PW1011 leaves a missing English name to PW1010', () => {
    assert.deepStrictEqual(check(PW1011, withTab({ name: { de: 'Übersicht' } })), []);
});
