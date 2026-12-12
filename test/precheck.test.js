'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { writeFiles, adapter } = require('./helpers.js');
const { precheck } = require('../lib/run.js');

const handler = (request, ctx, callback) =>
    callback(null, { body: JSON.stringify({ result: 'OK', version: '5.24.4', errors: ['[E1000] x'], warnings: [] }) });

test('without the official checker only rules run', async () => {
    const result = await precheck({ dir: writeFiles(adapter()), official: false, env: {} });
    assert.strictEqual(result.official, null);
    assert.strictEqual(result.target, null);
    assert.strictEqual(result.gitState, null);
    assert.ok(Array.isArray(result.findings));
    assert.strictEqual(result.version, require('../package.json').version);
});

test('with the official checker its result is attached', async () => {
    const result = await precheck({
        dir: writeFiles(adapter()),
        official: true,
        repo: 'https://github.com/someone/ioBroker.demo',
        env: {},
        handler,
    });
    assert.deepStrictEqual(result.target, { url: 'https://github.com/someone/ioBroker.demo', branch: null });
    assert.ok(result.official);
    assert.strictEqual(result.official.version, '5.24.4');
    assert.deepStrictEqual(
        result.official.findings.map(f => f.code),
        ['E1000'],
    );
});

test('without a GitHub repository the official part fails with a hint', async () => {
    const result = await precheck({ dir: writeFiles(adapter()), official: true, env: {}, handler });
    assert.ok(result.official);
    assert.match(String(result.official.failed), /--repo/);
    assert.deepStrictEqual(result.official.findings, []);
});

test('the package links its repository and lib/rules holds only rule files', () => {
    const pkg = require('../package.json');
    assert.deepStrictEqual(pkg.repository, {
        type: 'git',
        url: 'git+https://github.com/typhosj/iobroker-precheck.git',
    });
    assert.deepStrictEqual(pkg.bugs, { url: 'https://github.com/typhosj/iobroker-precheck/issues' });
    assert.strictEqual(pkg.homepage, 'https://github.com/typhosj/iobroker-precheck#readme');
    const dir = require('node:path').join(__dirname, '..', 'lib', 'rules');
    for (const file of require('node:fs').readdirSync(dir)) {
        assert.match(file, /^P[EWS]\d{4}\.js$/);
    }
});
