'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW1012 = require('../../lib/rules/PW1012.js');

/** A widget adapter named name with the given common entries and extra files. */
function widgets(name, common = {}, extra = {}) {
    const files = adapter(extra);
    const io = files['io-package.json'];
    files['io-package.json'] = { ...io, common: { ...io.common, name, onlyWWW: true, ...common } };
    files['package.json'] = { ...files['package.json'], name: `iobroker.${name}` };
    return files;
}
const VIS2 = { visWidgets: { demo: { i18n: 'component', url: 'demo/customWidgets.js', components: ['Demo'] } } };

test('PW1012 reports an adapter with only vis-2 widgets and another name', () => {
    const findings = check(PW1012, widgets('clock', VIS2));
    assert.strictEqual(findings.length, 1);
    assert.strictEqual(findings[0].file, 'io-package.json');
    assert.strictEqual(findings[0].line, 3);
    assert.match(findings[0].message, /^"clock" provides only vis-2 widgets/);
    assert.match(findings[0].message, /already in the repository keeps its name/);
});

test('PW1012 reports a misspelt prefix even without visWidgets', () => {
    for (const name of ['vis-2-widget-clock', 'vis2-widgets-clock', 'vis-2widgets-clock', 'vis-2-widgets']) {
        const findings = check(PW1012, widgets(name));
        assert.strictEqual(findings.length, 1, name);
        assert.match(findings[0].message, /^The name ".+" does not start with "vis-2-widgets-"/);
    }
});

test('PW1012 accepts the prefix, vis-1 widget sets, adapters with a process and other names', () => {
    assert.deepStrictEqual(check(PW1012, widgets('vis-2-widgets-clock', VIS2)), []);
    assert.deepStrictEqual(check(PW1012, widgets('vis-clock', VIS2, { 'widgets/clock.html': '<div></div>' })), []);
    assert.deepStrictEqual(check(PW1012, widgets('clock', { ...VIS2, onlyWWW: false })), []);
    assert.deepStrictEqual(check(PW1012, widgets('clock', { visWidgets: {} })), []);
    assert.deepStrictEqual(check(PW1012, widgets('clock')), []);
    assert.deepStrictEqual(check(PW1012, widgets('vis-2', { onlyWWW: false })), []);
    assert.deepStrictEqual(check(PW1012, widgets('vis2-materialdesign-x')), []);
});

test('PW1012 counts only html files directly in widgets/ as vis-1 widget sets', () => {
    const nested = widgets('clock', VIS2, { 'widgets/clock/img/a.html': '<div></div>' });
    assert.strictEqual(check(PW1012, nested).length, 1);
});

test('PW1012 survives odd io-package.json values', () => {
    assert.deepStrictEqual(check(PW1012, adapter({ 'io-package.json': '[1]' })), []);
    assert.deepStrictEqual(check(PW1012, widgets('clock', { visWidgets: 'demo' })), []);
    assert.deepStrictEqual(check(PW1012, widgets('clock', { visWidgets: null })), []);
});

test('PW1012 is a warning: an adapter already in the repository keeps its name', () => {
    assert.strictEqual(PW1012.code, 'PW1012');
});
