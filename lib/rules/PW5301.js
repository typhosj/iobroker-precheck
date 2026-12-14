'use strict';
const { roleRule, roleLiterals } = require('../roles.js');
const { deprecatedRoleReplacement } = require('./PW5303.js');

module.exports = {
    code: 'PW5301',
    title: 'Unknown state role',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            for (const s of roleLiterals(scan)) {
                if (!roleRule(s.value) && !deprecatedRoleReplacement(s.value)) {
                    findings.push({
                        file,
                        line: s.line,
                        message: `"${s.value}" is not a known ioBroker state role. Visualisations and the type detector cannot use it. Please pick a role from https://github.com/ioBroker/ioBroker.docs/blob/master/docs/en/dev/stateroles.md.`,
                    });
                }
            }
        }
        return findings;
    },
};
