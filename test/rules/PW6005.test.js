'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW6005 = require('../../lib/rules/PW6005.js');

const readme = changelog => adapter({ 'README.md': `# Demo\n\n## Changelog\n${changelog}\n## License\nMIT\n` });

test('PW6005 reports WORK IN PROGRESS below the newest entry', () => {
    const findings = check(PW6005, readme('### 0.0.11\n- a\n\n### **WORK IN PROGRESS**\n- b\n\n### 0.0.10\n- c\n'));
    assert.deepStrictEqual(
        findings.map(f => `${f.file}:${f.line}`),
        ['README.md:7'],
    );
});

test('PW6005 accepts WORK IN PROGRESS on top, its absence and commented placeholders', () => {
    assert.deepStrictEqual(check(PW6005, readme('### **WORK IN PROGRESS**\n- b\n\n### 0.0.11\n- a\n')), []);
    assert.deepStrictEqual(check(PW6005, readme('### 0.0.11\n- a\n')), []);
    const template =
        '<!--\n    Placeholder for the next version (at the beginning of the line):\n### **WORK IN PROGRESS**\n-->\n### 0.0.11\n- a\n';
    assert.deepStrictEqual(check(PW6005, readme(template)), []);
    // a later section is not the changelog
    const later = adapter({
        'README.md': '# Demo\n## Changelog\n### 1.0.0\n## Notes\n### a\n### **WORK IN PROGRESS**\n',
    });
    assert.deepStrictEqual(check(PW6005, later), []);
});

test('PW6005 keeps line numbers after multi-line comments and skips a missing README', () => {
    const findings = check(PW6005, readme('<!--\nx\ny\n-->\n### 1.0.0\n### **WORK IN PROGRESS**\n'));
    assert.deepStrictEqual(
        findings.map(f => f.line),
        [9],
    );
    assert.deepStrictEqual(check(PW6005, adapter()), []);
    assert.deepStrictEqual(check(PW6005, adapter({ 'README.md': '' })), []);
});
