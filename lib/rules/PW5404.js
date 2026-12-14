'use strict';
const { lineAt } = require('../source.js');

// Known limit: a method definition delObject(id) { counts as a call, the custom check is per file,
// and meta objects are included.
const DELETE = /\bdel(?:Foreign)?Object(?:Async)?\s*\(/g;

module.exports = {
    code: 'PW5404',
    title: 'Object deletion without a common.custom check',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan || /\bcustom\b/.test(scan.code)) {
                continue;
            }
            const calls = [...scan.bare.matchAll(DELETE)];
            if (calls.length) {
                findings.push({
                    file,
                    line: lineAt(scan.bare, calls[0].index),
                    message: `Objects are deleted here (${calls.length} ${calls.length === 1 ? 'call' : 'calls'}), but this file never looks at common.custom. Deleting an object also deletes the history, SQL or InfluxDB settings users made on it. Please skip or ask before deleting objects with common.custom.`,
                });
            }
        }
        return findings;
    },
};
