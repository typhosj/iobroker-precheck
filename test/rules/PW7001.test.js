'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW7001 = require('../../lib/rules/PW7001.js');

const LICENSE = name => `MIT License\n\nCopyright (c) 2024-2026 ${name}\n\nPermission is hereby granted...\n`;
const README = name =>
    `# Demo\n\n## Changelog\n\n### 0.1.0\n* x\n\n## License\n\nMIT License\n\nCopyright (c) 2026 ${name}\n`;

test('consistent names in all places', () => {
    const files = adapter({ LICENSE: LICENSE('Jane Doe <jane@example.com>'), 'README.md': README('jane doe') });
    assert.deepStrictEqual(check(PW7001, files), []);
});

test('takeover adapters: the current author on any copyright line is enough', () => {
    const license = 'Copyright (c) 2019-2023 Old Dev <old@example.com>\nCopyright (c) 2024-2026 Jane Doe\n';
    assert.deepStrictEqual(check(PW7001, adapter({ LICENSE: license })), []);
});

test('reports every place without the package.json author', () => {
    const files = adapter({
        'io-package.json': { common: { name: 'demo', authors: ['jdoe <jane@example.com>'] }, native: {} },
        LICENSE: LICENSE('J. Doe'),
        'README.md': README('Jane Doe'),
    });
    const findings = check(PW7001, files);
    assert.strictEqual(findings.length, 1);
    assert.strictEqual(findings[0].file, 'package.json');
    assert.match(
        findings[0].message,
        /Author "Jane Doe" from package\.json is missing in io-package\.json common\.authors, LICENSE\./,
    );
});

test('authors entries without a string name are skipped', () => {
    const io = authors => ({ common: { name: 'demo', authors }, native: {} });
    const odd = [null, 5, {}, { name: 5 }, { name: { toString: 1 } }, { name: '' }];
    // only odd entries: nothing to compare with
    assert.deepStrictEqual(check(PW7001, adapter({ 'io-package.json': io(odd) })), []);
    // odd entries next to a matching name: still fine
    assert.deepStrictEqual(check(PW7001, adapter({ 'io-package.json': io([...odd, 'Jane Doe']) })), []);
    // odd entries next to a different name: still reported
    const findings = check(PW7001, adapter({ 'io-package.json': io([...odd, { name: 'John Roe' }]) }));
    assert.strictEqual(findings.length, 1);
    assert.match(findings[0].message, /missing in io-package\.json common\.authors/);
});

test('author as object, unicode names and missing places', () => {
    const files = adapter({
        'package.json': { name: 'iobroker.demo', author: { name: 'Jürgen Müller', email: 'j@example.com' } },
        'io-package.json': { common: { name: 'demo', authors: ['Jürgen Müller <j@example.com>'] }, native: {} },
        LICENSE: LICENSE('Jürgen Müller'),
    });
    assert.deepStrictEqual(check(PW7001, files), []);
    assert.deepStrictEqual(check(PW7001, adapter({ 'package.json': { name: 'iobroker.demo' } })), []);
    assert.deepStrictEqual(check(PW7001, { 'package.json': '{' }), []);
});
