'use strict';
const { lineAt } = require('../source.js');

// Known limit: only 'de' and 'de-DE' as the first argument; arrays, de-AT, de-CH and variables are not caught.
const CALL = /\b(?:toLocale(?:Date|Time)?String|Intl\s*\.\s*\w+)\s*\(\s*(['"`])de(?:-DE)?\1/g;

module.exports = {
    code: 'PS5203',
    title: 'Fixed German locale',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            // code keeps strings; a match must start outside a string, so check bare at its start
            for (const m of scan.code.matchAll(CALL)) {
                if (scan.bare[m.index] !== scan.code[m.index]) {
                    continue;
                }
                findings.push({
                    file,
                    line: lineAt(scan.code, m.index),
                    message:
                        'Dates or numbers are formatted with a fixed German locale. Users of other languages get German formats. Please use the system language (system.config common.language) or leave the locale out.',
                });
            }
        }
        return findings;
    },
};
