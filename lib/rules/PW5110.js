'use strict';
const { lineAt } = require('../source.js');

// Matched in "bare" code (comments and literals blanked), so texts and regular expressions that
// only mention the option do not count.
const DISABLED = /\brejectUnauthorized\s*[:=]\s*false\b|\bNODE_TLS_REJECT_UNAUTHORIZED\b/g;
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
            // process.env['NODE_TLS_REJECT_UNAUTHORIZED'] = '0'
            for (const s of scan.strings) {
                if (/^NODE_TLS_REJECT_UNAUTHORIZED$/.test(s.value)) {
                    findings.push({ file, line: s.line, message: MESSAGE });
                }
            }
        }
        return findings;
    },
};
