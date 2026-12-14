'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW5401 = require('../../lib/rules/PW5401.js');
const PW5402 = require('../../lib/rules/PW5402.js');

test('PW5401 reports axios without any timeout', () => {
    const files = adapter({
        'main.js': "const axios = require('axios');\naxios.get(url);\n",
        'lib/api.js': "import axios from 'axios';\n",
    });
    assert.deepStrictEqual(
        check(PW5401, files).map(f => `${f.file}:${f.line}`),
        ['lib/api.js:1', 'main.js:1'],
    );
});

test('PW5401 accepts a timeout anywhere in the source and files without axios', () => {
    const withTimeout = adapter({
        'main.js': "const axios = require('axios');\n",
        'lib/http.js': 'module.exports = axios.create({ timeout: 10000 });\n',
    });
    assert.deepStrictEqual(check(PW5401, withTimeout), []);
    assert.deepStrictEqual(
        check(PW5401, adapter({ 'main.js': "const axios = require('axios');\naxios.defaults.timeout = 5000;\n" })),
        [],
    );
    assert.deepStrictEqual(check(PW5401, adapter({ 'main.js': "// require('axios')\nconst x = 'axios';\n" })), []);
});

test('PW5402 reports fetch calls without a signal', () => {
    const main = [
        'await fetch(url);',
        "await fetch(url, { method: 'POST' });",
        'const r = await fetch(`${base}/x`,\n    { headers });',
        '',
    ].join('\n');
    assert.deepStrictEqual(
        check(PW5402, adapter({ 'main.js': main })).map(f => f.line),
        [1, 2, 3],
    );
});

test('PW5402 accepts a signal, option variables, spreads, methods and definitions', () => {
    const main = [
        'await fetch(url, { signal: AbortSignal.timeout(5000) });',
        'await fetch(url, options);',
        'await fetch(url, { ...defaults, method: "GET" });',
        'await this.client.fetch(url);',
        'async fetch(url) { return 1; }',
        'function fetch(u) {}',
        '// fetch(url)',
        '',
    ].join('\n');
    assert.deepStrictEqual(check(PW5402, adapter({ 'main.js': main })), []);
});
