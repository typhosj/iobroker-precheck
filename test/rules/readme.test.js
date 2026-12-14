'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PS6002 = require('../../lib/rules/PS6002.js');
const PS6003 = require('../../lib/rules/PS6003.js');

const long = 'This adapter connects ioBroker to the device and reads its values every minute. '.repeat(6);
const readme = body =>
    adapter({
        'README.md': `# Demo\n\n[![npm](https://img.shields.io/npm/v/x.svg)](https://npmjs.com)\n\n${body}\n\n## Changelog\n### 1.0.0\n- ${long}\n\n## License\nMIT\n`,
    });

test('PS6002 reports a short README and one without external links', () => {
    const findings = check(PS6002, readme('## Description\nControls the device.'));
    assert.strictEqual(findings.length, 2);
    assert.match(findings[0].message, /400/);
    assert.match(findings[1].message, /link/);
});

test('PS6002 accepts a described adapter with a product link', () => {
    assert.deepStrictEqual(check(PS6002, readme(`${long}\n\nSee [the vendor](https://www.example.com/product).`)), []);
    assert.strictEqual(check(PS6002, readme(`${long}\n\nSee https://github.com/x/y.`)).length, 1);
    assert.deepStrictEqual(check(PS6002, adapter()), []);
});

test('PS6003 reports build instructions in a development section', () => {
    const text =
        '# Demo\n\n## Usage\nrun `npm run start` in the UI? no\n\n## Development\n### Build\n```\nnpm run build\n```\n\n## Changelog\n';
    const findings = check(PS6003, adapter({ 'README.md': text }));
    assert.deepStrictEqual(
        findings.map(f => f.line),
        [6, 7],
    );
});

test('PS6003 accepts a development section without npm run', () => {
    const text = '# Demo\n\n## Contributing\nPull requests are welcome.\n\n## Changelog\n';
    assert.deepStrictEqual(check(PS6003, adapter({ 'README.md': text })), []);
});
