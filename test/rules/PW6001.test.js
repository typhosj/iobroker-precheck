'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check, makeRepo } = require('../helpers.js');
const { githubOwner } = require('../../lib/helpers.js');
const PW6001 = require('../../lib/rules/PW6001.js');

test('githubOwner understands the usual repository notations', () => {
    const owner = repository => githubOwner(makeRepo({ 'package.json': { name: 'iobroker.demo', repository } }));
    assert.strictEqual(owner({ type: 'git', url: 'git+https://github.com/me/ioBroker.demo.git' }), 'me');
    assert.strictEqual(owner('git@github.com:me/ioBroker.demo.git'), 'me');
    assert.strictEqual(owner('github:me/ioBroker.demo'), 'me');
    assert.strictEqual(owner('me/ioBroker.demo'), 'me');
    assert.strictEqual(owner(undefined), '');
});

test('reports GitHub install instructions in translated READMEs and docs', () => {
    const files = adapter({
        'README.de.md': '# Demo\n\nInstallation:\n\n```\niobroker url https://github.com/someone/ioBroker.demo\n```\n',
        'docs/en/setup.md': 'Text\n\nnpm install iobroker.demo\n',
        'docs/de/README.md':
            'Installiere ueber **[GitHub](https://github.com/someone/ioBroker.demo)**: install from https://github.com/x\n',
    });
    assert.deepStrictEqual(
        check(PW6001, files).map(f => `${f.file}:${f.line}`),
        ['README.de.md:6', 'docs/de/README.md:1', 'docs/en/setup.md:3'],
    );
});

test('ignores README.md itself, clean docs and other files', () => {
    const files = adapter({
        'README.md': 'npm install iobroker.demo\n',
        'README-de.md': '# Demo\nInstall it through the admin.\n',
        'CHANGELOG_OLD.md': 'npm install iobroker.demo\n',
        'docs/notes.txt': 'npm install iobroker.demo\n',
    });
    assert.deepStrictEqual(check(PW6001, files), []);
});
