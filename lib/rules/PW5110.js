'use strict';
const { lineAt } = require('../source.js');

// Matched in "bare" code (comments and literals blanked), so texts and regular expressions that
// only mention the option do not count.
const DISABLED = /\brejectUnauthorized\s*[:=]\s*false\b/g;
// Matched in "code" (comments blanked, strings kept) because the variable name may be a string key:
// process.env.X = '0', process.env['X'] = 0, { X: '0' }. Reads, '1', delete and === '0' do not match.
// The name counts only as code (still there in "bare") or as a whole quoted key, so a text that
// merely mentions "X=0" does not.
const ENV_DISABLED = /(["'`]?)\bNODE_TLS_REJECT_UNAUTHORIZED(["'`]?)\]?\s*[:=](?!=)\s*(?:0\b|'0'|"0"|`0`)/g;
const MESSAGE =
    'TLS certificate validation is disabled here, which allows man-in-the-middle attacks. If a device needs a self-signed certificate, make this a user option that is off by default.';

module.exports = {
    code: 'PW5110',
    title: 'TLS certificate validation disabled',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            for (const m of scan.bare.matchAll(DISABLED)) {
                findings.push({ file, line: lineAt(scan.bare, m.index), message: MESSAGE });
            }
            for (const m of scan.code.matchAll(ENV_DISABLED)) {
                const [, open, close] = m;
                const isCode = !open && !close && scan.bare[m.index] !== ' ';
                const isKey = open && open === close && scan.bare[m.index] === open;
                if (isCode || isKey) {
                    findings.push({ file, line: lineAt(scan.code, m.index), message: MESSAGE });
                }
            }
        }
        return findings;
    },
};
