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
// Certificate pinning: the file reads the peer certificate and compares a fingerprint, so
// rejectUnauthorized: false only lets a self-signed certificate through to that check. Matched in
// "bare" code, so comments and texts about fingerprints do not count.
// Known limit: decided per file, so a second connection without pinning in the same file is missed.
const PINNING = [/\bgetPeerCertificate\s*\(/, /fingerprint/i];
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
            if (!PINNING.every(re => re.test(scan.bare))) {
                for (const m of scan.bare.matchAll(DISABLED)) {
                    findings.push({ file, line: lineAt(scan.bare, m.index), message: MESSAGE });
                }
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
