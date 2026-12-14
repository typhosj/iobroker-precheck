'use strict';
// Loaded on the first roleRule call from an internal path of RepoChecker, guarded by
// test/upstream.test.js. Required lazily: if upstream moves the file, only the rules that look up
// a role fail (PE9999), not the whole CLI.
/** @type {Record<string, any>} */
let STATE_ROLE_RULES;

// Copied from @iobroker/repochecker 5.24.4 (commit b2929d4), lib/objectStructure.js
// createRoleRuleMaps and getRoleRule. Guarded by test/upstream.test.js.
/* eslint-disable curly */
function createRoleRuleMaps() {
    const exactRules = new Map();
    const prefixRules = [];

    for (const [role, rule] of Object.entries(STATE_ROLE_RULES)) {
        if (role.endsWith('*')) {
            prefixRules.push({ prefix: role.slice(0, -1), rule });
        } else if (role.endsWith('.')) {
            prefixRules.push({ prefix: role, rule });
        } else {
            exactRules.set(role, rule);
        }
    }

    return { exactRules, prefixRules };
}

function getRoleRule(role, { exactRules, prefixRules }) {
    if (exactRules.has(role)) return exactRules.get(role);

    for (const { prefix, rule } of prefixRules) {
        if (role.startsWith(prefix)) return rule;
    }

    if (role.includes('.setting.')) {
        const base = role.replace('.setting.', '.');
        if (exactRules.has(base)) return exactRules.get(base);
        for (const { prefix, rule } of prefixRules) {
            if (base.startsWith(prefix)) return rule;
        }
    }

    return null;
}
/* eslint-enable curly */
// End of the copy.

/** @type {ReturnType<typeof createRoleRuleMaps> | undefined} */
let maps;
/** @param {string} role */
function roleRule(role) {
    if (!maps) {
        ({ STATE_ROLE_RULES } = require('@iobroker/repochecker/lib/config_StateRoles.js'));
        maps = createRoleRuleMaps();
    }
    return getRoleRule(role, maps);
}

const ROLE_KEY_BEFORE = /(?:\brole|(["'])role\1)\s*(?::|=(?!=))\s*$/;
const COMPARED_AFTER = /^\s*[=!]==?/;

/**
 * String literals assigned to a role key: { role: 'x' }, common.role = 'x'.
 *
 * @param {ReturnType<typeof import('./source.js').tokenize>} scan
 */
function roleLiterals(scan) {
    return scan.strings.filter(s => {
        // Known limit: only the 40 characters before the literal are searched for the role key.
        if (s.value.includes('${}') || !ROLE_KEY_BEFORE.test(scan.code.slice(Math.max(0, s.index - 40), s.index))) {
            return false;
        }
        const close = scan.bare.indexOf(scan.bare[s.index], s.index + 1);
        return close < 0 || !COMPARED_AFTER.test(scan.code.slice(close + 1, close + 10));
    });
}

module.exports = { roleRule, roleLiterals, ROLE_KEY_BEFORE, COMPARED_AFTER };
