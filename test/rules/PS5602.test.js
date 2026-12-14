'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PS5602 = require('../../lib/rules/PS5602.js');

test('PS5602 reports translation keys used nowhere', () => {
    const files = adapter({
        'admin/i18n/en.json': { Interval: 'Interval', 'Host name': 'Host name', 'Old label': 'x', Unused: 'y' },
        'admin/i18n/de.json': { 'Old label': 'x' },
        'admin/jsonConfig.json': { items: { host: { label: 'Host name' } } },
        'main.js': "this.log.info(I18n.translate('Interval'));\n",
    });
    const findings = check(PS5602, files);
    assert.strictEqual(findings.length, 1);
    assert.strictEqual(findings[0].file, 'admin/i18n/en.json');
    assert.match(findings[0].message, /2 keys.*"Old label", "Unused"/);
});

test('PS5602 counts keys used in io-package.json, widgets and admin pages', () => {
    const files = adapter({
        'admin/i18n/en/translations.json': { a: 'A', b: 'B', c: 'C' },
        'io-package.json': { common: { name: 'demo', titleLang: { en: 'a' } }, native: {}, instanceObjects: [] },
        'widgets/demo/words.js': "systemDictionary = { 'b': { en: 'B' } };\n",
        'admin/tab.html': '<span class="translate">c</span><script>_(`c`)</script>\n',
    });
    // "a" appears as "a" in io-package.json; that is enough
    assert.deepStrictEqual(check(PS5602, files), []);
    assert.deepStrictEqual(check(PS5602, adapter({ 'admin/i18n/en.json': '{ broken' })), []);
});
