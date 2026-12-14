'use strict';
const { lineAt } = require('../source.js');

const IMPORT = /\brequire\s*\(\s*(['"`])axios\1\s*\)|\bfrom\s+(['"])axios\2|\bimport\s+(['"])axios\3/;
// Known limit: any timeout =, timeout: or signal: anywhere in the source hides the finding.
const BOUNDED = /\btimeout\s*(?::|=(?!=))|\.defaults\.timeout\b|\bsignal\s*:/;

module.exports = {
    code: 'PW5401',
    title: 'axios without a timeout',
    supersededBy: [],
    check(repo) {
        const imports = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            if (BOUNDED.test(scan.bare)) {
                return [];
            }
            const m = IMPORT.exec(scan.code);
            if (m) {
                imports.push({ file, line: lineAt(scan.code, m.index) });
            }
        }
        return imports.map(i => ({
            ...i,
            message:
                'axios is used without a timeout anywhere in the source. A request to a device that does not answer then hangs forever. Please set a timeout per request or axios.create({ timeout }).',
        }));
    },
};
