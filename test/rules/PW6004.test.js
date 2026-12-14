'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW6004 = require('../../lib/rules/PW6004.js');

/** The demo adapter with common.docs set (undefined leaves it out) plus extra files. */
function withDocs(docs, extra) {
    const base = adapter();
    const common = { ...base['io-package.json'].common, docs };
    return adapter({ 'io-package.json': { ...base['io-package.json'], common }, ...extra });
}

const files = findings => findings.map(f => f.file);

test('PW6004 reports translated READMEs in the root', () => {
    const findings = check(
        PW6004,
        withDocs(
            { de: 'README-de.md' },
            { 'README-de.md': '# Demo\n', 'README_ZH-CN.md': '# Demo\n', 'README.fr.md': '#\n' },
        ),
    );
    assert.deepStrictEqual(files(findings), ['README-de.md', 'README.fr.md', 'README_ZH-CN.md']);
    assert.match(findings[2].message, /doc\/zh-cn\/README\.md/);
});

test('PW6004 reports a docs/ folder once and its languages missing in common.docs', () => {
    const findings = check(
        PW6004,
        withDocs(undefined, { 'docs/de/README.md': '#\n', 'docs/de/setup.md': '#\n', 'docs/spec/api.md': '#\n' }),
    );
    assert.deepStrictEqual(files(findings), ['docs/de/README.md', 'docs/de/README.md']);
    assert.match(findings[0].message, /rename docs\/ to doc\//);
    assert.match(findings[1].message, /common\.docs.*"de"/);
});

test('PW6004 reports doc/<lang>/ without its key in common.docs', () => {
    const findings = check(
        PW6004,
        withDocs({ en: 'README.md', de: 'doc/de/README.md' }, { 'doc/de/README.md': '#\n', 'doc/fr/README.md': '#\n' }),
    );
    assert.deepStrictEqual(files(findings), ['doc/fr/README.md']);
    assert.match(findings[0].message, /common\.docs.*"fr"/);
});

test('PW6004 accepts the expected structure and unrelated files', () => {
    const extra = {
        'doc/de/README.md': '#\n',
        'doc/de/img/x.md': '#\n',
        // developer documentation is not linked through common.docs
        'doc/en/DEVELOPMENT.md': '#\n',
        'doc/DESIGN.md': '#\n',
        'doc/images/x.png': 'png',
        'docs/images/screen.png': 'png',
        'README.md': '#\n',
        'README-old.md': '#\n',
        'README-developer.md': '#\n',
        'admin/README-de.md': '#\n',
    };
    assert.deepStrictEqual(check(PW6004, withDocs({ de: ['doc/de/README.md'] }, extra)), []);
});

test('PW6004 treats odd common.docs values as missing and skips without io-package.json', () => {
    for (const docs of ['doc/de/README.md', 5, null, ['de']]) {
        assert.strictEqual(check(PW6004, withDocs(docs, { 'doc/de/README.md': '#\n' })).length, 1, String(docs));
    }
    const { 'io-package.json': _omit, ...rest } = adapter({ 'doc/de/README.md': '#\n' });
    assert.deepStrictEqual(check(PW6004, rest), []);
});
