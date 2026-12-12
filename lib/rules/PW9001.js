'use strict';

/** @type {[RegExp, string][]} */
const STRAY = [
    [/\.(bak|orig|old|tmp)$/i, 'looks like a backup or temporary file'],
    [/~$/, 'looks like an editor backup'],
    [/^README\.html?$/i, 'duplicates README.md; GitHub and ioBroker only use README.md'],
    [/^=/, 'was most likely created by a mistyped npm command such as npm install foo@>=1.2'],
];

module.exports = {
    code: 'PW9001',
    title: 'Stray files',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.files) {
            const base = file.slice(file.lastIndexOf('/') + 1);
            const hit = STRAY.find(([pattern]) => pattern.test(base));
            if (hit) {
                findings.push({ file, message: `${file} ${hit[1]}. Please delete it from the repository.` });
            }
        }
        return findings;
    },
};
