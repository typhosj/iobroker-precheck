'use strict';
const { roleRule, roleLiterals } = require('../roles.js');
const { deprecatedRoleReplacement } = require('./PW5303.js');
const { enclosingBrace, closingIndex, topLevel } = require('../source.js');

const STRUCTURAL = /(?:\btype|(["'])type\1)\s*:\s*(['"`])(?:channel|device|folder)\2/;

/**
 * Whether the object around index, or the one around that, is a channel, device or folder: their
 * roles (info, thermostat, light.dimmer, ...) are not state roles.
 *
 * @param {ReturnType<typeof import('../source.js').tokenize>} scan
 * @param {number} index
 */
function inStructuralObject(scan, index) {
    let open = enclosingBrace(scan.bare, index);
    for (let level = 0; level < 2 && open >= 0; level++) {
        const close = closingIndex(scan.bare, open);
        if (close > open && STRUCTURAL.test(topLevel(scan.code, scan.bare, open, close))) {
            return true;
        }
        open = enclosingBrace(scan.bare, open);
    }
    return false;
}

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
                if (!roleRule(s.value) && !deprecatedRoleReplacement(s.value) && !inStructuralObject(scan, s.index)) {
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
