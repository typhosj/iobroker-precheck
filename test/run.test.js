'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { makeRepo, writeFiles, adapter } = require('./helpers.js');
const { severityOf, sortFindings } = require('../lib/findings.js');
const { loadRules, runRules, dropSuperseded, exitCode } = require('../lib/run.js');

const rule = (code, check, supersededBy = []) => ({ code, title: code, supersededBy, check });

test('severity comes from the code letter', () => {
    assert.strictEqual(severityOf('PE1001'), 'error');
    assert.strictEqual(severityOf('PW5101'), 'warning');
    assert.strictEqual(severityOf('PS1003'), 'suggestion');
    assert.strictEqual(severityOf('E6013'), 'error');
    assert.strictEqual(severityOf('S0052'), 'suggestion');
    assert.strictEqual(severityOf(''), 'warning');
});

test('findings are sorted by code, file, line and message without locale', () => {
    /** @type {import('../lib/findings.js').Finding[]} */
    const list = [
        { code: 'PW2', severity: 'warning', message: 'b', file: 'a.js', line: 3 },
        { code: 'PW2', severity: 'warning', message: 'a', file: 'a.js', line: 3 },
        { code: 'PW2', severity: 'warning', message: 'x', file: 'a.js', line: 1 },
        { code: 'PE1', severity: 'error', message: 'x', file: 'Z.js' },
        { code: 'PE1', severity: 'error', message: 'x', file: 'a.js' },
    ];
    assert.deepStrictEqual(
        sortFindings(list).map(f => `${f.code} ${f.file}:${f.line || 0} ${f.message}`),
        ['PE1 Z.js:0 x', 'PE1 a.js:0 x', 'PW2 a.js:1 x', 'PW2 a.js:3 a', 'PW2 a.js:3 b'],
    );
});

test('runRules adds code and severity and keeps file and line only when set', () => {
    const repo = makeRepo(adapter());
    const findings = runRules(repo, [
        rule('PW0002', () => [{ message: 'two', file: 'main.js', line: 4 }]),
        rule('PS0001', () => [{ message: 'one' }]),
    ]);
    assert.deepStrictEqual(findings, [
        { code: 'PS0001', severity: 'suggestion', message: 'one' },
        { code: 'PW0002', severity: 'warning', message: 'two', file: 'main.js', line: 4 },
    ]);
});

test('a throwing rule becomes PE9999 and does not stop the others', () => {
    const repo = makeRepo(adapter());
    const findings = runRules(repo, [
        rule('PW0001', () => {
            throw new Error('boom');
        }),
        rule('PW0002', () => [{ message: 'still here' }]),
    ]);
    assert.deepStrictEqual(
        findings.map(f => f.code),
        ['PE9999', 'PW0002'],
    );
    assert.match(findings[0].message, /PW0001 failed: boom/);
});

test('a rule with malformed output becomes PE9999 and does not stop the others', () => {
    const repo = makeRepo(adapter());
    const bad = [{}, 'x', 5, [null], [5], [{}], [{ message: 5 }], [{ message: 'ok' }, null]];
    const findings = runRules(repo, [
        ...bad.map((result, i) => rule(`PW010${i}`, () => result)),
        rule('PW0200', () => [{ message: 'still here' }]),
    ]);
    assert.deepStrictEqual(
        findings.map(f => f.code),
        [...bad.map(() => 'PE9999'), 'PW0200'],
    );
    assert.match(findings[0].message, /PW0100 failed: result is not a list/);
    // a malformed list drops all findings of that rule, not just the bad entry
    assert.ok(!findings.some(f => f.message === 'ok'));
});

test('runRules keeps only a string file and a positive whole line', () => {
    const repo = makeRepo(adapter());
    const findings = runRules(repo, [
        rule('PW0001', () => [{ message: 'a', file: 5, line: 0 }]),
        rule('PW0002', () => [{ message: 'b', file: 'x.js', line: 1.5 }]),
        rule('PW0003', () => [{ message: 'c', file: 'x.js', line: -1 }]),
        rule('PW0004', () => [{ message: 'd', file: 'x.js', line: 1 }]),
    ]);
    assert.deepStrictEqual(findings, [
        { code: 'PW0001', severity: 'warning', message: 'a' },
        { code: 'PW0002', severity: 'warning', message: 'b', file: 'x.js' },
        { code: 'PW0003', severity: 'warning', message: 'c', file: 'x.js' },
        { code: 'PW0004', severity: 'warning', message: 'd', file: 'x.js', line: 1 },
    ]);
});

test('dropSuperseded silences rules whose official code was reported', () => {
    const rules = [rule('PW0001', () => [], ['E6013']), rule('PW0002', () => [])];
    /** @type {import('../lib/findings.js').Finding[]} */
    const findings = [
        { code: 'PW0001', severity: 'warning', message: 'a' },
        { code: 'PW0002', severity: 'warning', message: 'b' },
    ];
    assert.deepStrictEqual(
        dropSuperseded(findings, rules, new Set(['E6013'])).map(f => f.code),
        ['PW0002'],
    );
    assert.strictEqual(dropSuperseded(findings, rules, new Set()).length, 2);
});

test('exitCode', () => {
    /** @type {import('../lib/findings.js').Finding[]} */
    const w = [{ code: 'PW1', severity: 'warning', message: '' }];
    /** @type {import('../lib/findings.js').Finding[]} */
    const e = [{ code: 'PE1', severity: 'error', message: '' }];
    /** @type {import('../lib/findings.js').Finding[]} */
    const s = [{ code: 'PS1', severity: 'suggestion', message: '' }];
    assert.strictEqual(exitCode([], false, 'error'), 0);
    assert.strictEqual(exitCode(w, false, 'error'), 0);
    assert.strictEqual(exitCode(w, false, 'warning'), 1);
    assert.strictEqual(exitCode(s, false, 'warning'), 0);
    assert.strictEqual(exitCode(e, false, 'error'), 1);
    assert.strictEqual(exitCode(e, false, 'never'), 0);
    assert.strictEqual(exitCode([], true, 'error'), 1);
    assert.strictEqual(exitCode([], true, 'never'), 0);
});

test('loadRules takes only rule files, sorted, and copes with a missing folder', () => {
    const dir = writeFiles({
        'PW0002.js': "module.exports = { code: 'PW0002', title: '', supersededBy: [], check: () => [] };",
        'PE0001.js': "module.exports = { code: 'PE0001', title: '', supersededBy: [], check: () => [] };",
        'helper.js': 'module.exports = {};',
    });
    assert.deepStrictEqual(
        loadRules(dir).map(r => r.code),
        ['PE0001', 'PW0002'],
    );
    assert.deepStrictEqual(loadRules(`${dir}/missing`), []);
});

test('runRules puts every message on one line', () => {
    const repo = makeRepo(adapter());
    const findings = runRules(repo, [
        rule('PW0001', () => [{ message: 'a\n::error file=x::spoofed\r\n  b' }]),
        rule('PW0002', () => {
            throw new Error('first\nsecond');
        }),
    ]);
    assert.deepStrictEqual(
        findings.map(f => f.message),
        [
            'Rule PW0002 failed: first second. Please report this as a bug of iobroker-precheck.',
            'a ::error file=x::spoofed b',
        ],
    );
});

test('no rule fails on missing, invalid or odd files', async t => {
    const base = adapter();
    const { 'io-package.json': _omit, ...withoutIoPackage } = base;
    const ioPackage = common => ({ common, native: {}, instanceObjects: [] });
    const repos = {
        'empty folder': {},
        'no io-package.json': withoutIoPackage,
        'invalid JSON': adapter({ 'package.json': '{ "name": ', 'io-package.json': '{ common: }' }),
        // loadRepo turns array roots into null; the rules then see the same as for invalid JSON
        'root arrays in package files': adapter({ 'package.json': [], 'io-package.json': [] }),
        // jsonConfig is parsed by the rules themselves
        'jsonConfig root array': adapter({ 'admin/jsonConfig.json': [] }),
        'jsonConfig null': adapter({ 'admin/jsonConfig.json': 'null' }),
        'jsonConfig number': adapter({ 'admin/jsonConfig.json': '5' }),
        'common is a string': adapter({ 'io-package.json': ioPackage('x') }),
        'odd package.json values': adapter({
            'package.json': { name: 5, main: 5, author: { name: 5 }, repository: 5, engines: 'x' },
            'io-package.json': ioPackage({
                name: 5,
                icon: 5,
                extIcon: 5,
                titleLang: 'x',
                authors: 'x',
                onlyWWW: 'yes',
                docs: 'x',
            }),
            'README-de.md': '',
            'doc/de/README.md': '',
            'docs/x.md': '',
        }),
        'odd engines and docs': adapter({
            'package.json': { name: 'iobroker.demo', engines: { node: { min: 20 } } },
            'io-package.json': ioPackage({ name: 'demo', onlyWWW: true, docs: { de: null, toString: 1 } }),
            'doc/toString/README.md': '',
        }),
        'odd values': adapter({
            'io-package.json': {
                common: {
                    name: 'demo',
                    icon: 'demo.png',
                    authors: [null, 1, {}, { name: { toString: 1 } }],
                    adminTab: { name: 5 },
                },
                native: {},
                instanceObjects: [null, 1, { _id: { toString: 1 }, type: 'state', common: { write: true } }],
            },
            'admin/jsonConfig.json': {
                type: 'panel',
                items: {
                    pollInterval: { type: 'number', attr: 5, max: 'x' },
                    // a unit suffix, so PW5502 gets as far as max
                    pollIntervalSec: { type: 'number', max: 'x' },
                    timeoutMs: { type: 'number', max: { a: 1 } },
                    empty: null,
                    number: 5,
                },
            },
        }),
        'broken source and empty files': adapter({
            'main.js': "'use strict';\nconst x = `unterminated /opt/iobroker ${",
            'lib/empty.js': '',
            'admin/demo.png': Buffer.alloc(0),
            'README.md': '',
            LICENSE: '',
        }),
        'unterminated role and odd changelog': adapter({
            'main.js': "const a = { role: 'indicator.reachable",
            'README.md': '## Changelog\n### 1.0.0\n<!-- open\n### **WORK IN PROGRESS**\n',
        }),
        'odd batch 2 input': adapter({
            'io-package.json': ioPackage({ name: 'demo', states: 5 }),
            'main.js': [
                "this.log.info('Verbindung ${",
                'onStateChange(id, state) {',
                "const o = { role: 'switch', type: 5, read: 'x' };",
                'fetch(',
                "this.delObject('a'",
                'this.setObjectAsync(`a.${',
                "adapter.on('message', obj => {",
            ].join('\n'),
            'admin/i18n/en.json': [],
            'admin/i18n/en/translations.json': '"text"',
            'README.md': '## Development\n```\nnpm run build\n',
        }),
        'odd native and states': adapter({
            'io-package.json': {
                common: { name: 'demo' },
                native: [1, 2],
                instanceObjects: [{ _id: 'x', common: { name: { en: 5 }, desc: null, states: [1, 'Gerät aus'] } }],
            },
        }),
        'odd used resources': adapter({
            'io-package.json': {
                common: { name: 'demo', declareUsedResources: true, dependencies: { 'js-controller': 8 } },
                native: 'port',
            },
            'main.js': "http.createServer(h).listen(\nsocket.bind(\nrequire('dgram'); this.registerUsedResource(",
        }),
        'odd translated texts': adapter({
            'io-package.json': {
                common: { name: 'demo' },
                native: {},
                instanceObjects: [{ _id: 5, common: { name: { en: 'a', de: 'b' }, desc: { en: null } } }, 'x'],
            },
            'main.js': "const t = { en: `a ${ { de: 'b' } } c`, de: 'd',\n{ en: '",
        }),
        'odd tables': adapter({
            'io-package.json': { common: { name: 'demo' }, native: {}, encryptedNative: { apiKeys: 1 } },
            'admin/jsonConfig.json': {
                type: 'panel',
                items: {
                    apiKeys: {
                        type: 'table',
                        encryptedAttributes: [null],
                        items: [{ attr: 'key', title: 5 }, [], 'x'],
                    },
                    list: { type: 'accordion', items: { attr: 'token' } },
                },
            },
        }),
        'odd adapter class and placeholders': adapter({
            'main.js':
                "class A extends Adapter<{ a: 1 }> { connected\nthis.connected =\n'${a.'; '${'; \"${x}\".replace(\n",
            'lib/b.js': "class B extends x.Adapter {}\n'${$}' + '\\${'",
        }),
        'odd widget adapter': adapter({
            'package.json': { name: 'iobroker.vis-2-widget-' },
            'io-package.json': { common: { name: 7, onlyWWW: 'yes', visWidgets: [1] } },
            widgets: 'not a folder',
        }),
    };
    const rules = loadRules();
    assert.ok(rules.length > 0);
    for (const [name, files] of Object.entries(repos)) {
        // one subtest per case, so a throw while loading names the case; a throwing rule shows up
        // as PE9999
        await t.test(name, () => {
            const findings = runRules(makeRepo(files), rules);
            assert.deepStrictEqual(
                findings.filter(f => f.code === 'PE9999'),
                [],
            );
        });
    }
});
