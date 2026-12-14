'use strict';
const { closingIndex, topLevel, lineAt } = require('../source.js');

const FETCH = /(?<![.\w$])fetch\s*\(/g;
const DEFINITION = /\b(?:function|async)\s*$/;

module.exports = {
    code: 'PW5402',
    title: 'fetch without a signal',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            for (const m of scan.bare.matchAll(FETCH)) {
                const open = m.index + m[0].length - 1;
                const close = closingIndex(scan.bare, open);
                if (close < 0 || DEFINITION.test(scan.bare.slice(Math.max(0, m.index - 20), m.index))) {
                    continue;
                }
                if (/^\s*\{/.test(scan.bare.slice(close + 1, close + 40))) {
                    continue; // fetch(url) { ... }: a method definition
                }
                const flat = topLevel(scan.bare, scan.bare, open, close);
                const comma = flat.indexOf(',');
                const second = comma < 0 ? '' : scan.code.slice(open + 1 + comma + 1, close).trim();
                if (second && !second.startsWith('{')) {
                    continue; // options in a variable: unknown
                }
                // Known limit: the word signal in a string counts, and browser code under src/ is not
                // told apart from adapter code.
                if (/\bsignal\b|\.\.\./.test(second)) {
                    continue;
                }
                findings.push({
                    file,
                    line: lineAt(scan.bare, m.index),
                    message:
                        'fetch() is called without a signal, so the adapter cannot stop a request to a device that no longer answers. Please pass { signal: AbortSignal.timeout(ms) }.',
                });
            }
        }
        return findings;
    },
};
