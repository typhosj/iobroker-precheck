'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW9001 = require('../../lib/rules/PW9001.js');

test('reports backups, README.html and npm typo files', () => {
    const files = adapter({
        'main.js.bak': 'x',
        'admin/index.orig': 'x',
        'lib/old/tool.old': 'x',
        'notes.tmp': 'x',
        'main.js~': 'x',
        'README.html': 'x',
        '=7.6.20': '',
    });
    const findings = check(PW9001, files);
    assert.deepStrictEqual(
        findings.map(f => f.file),
        ['=7.6.20', 'README.html', 'admin/index.orig', 'lib/old/tool.old', 'main.js.bak', 'main.js~', 'notes.tmp'],
    );
    assert.match(findings[0].message, /mistyped npm command/);
});

test('ordinary files pass', () => {
    const files = adapter({ 'README.md': '# x', 'lib/older.js': '', 'admin/temp.png': '', 'docs/backup-guide.md': '' });
    assert.deepStrictEqual(check(PW9001, files), []);
});
