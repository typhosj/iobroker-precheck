'use strict';
const { roleRule, roleLiterals } = require('../roles.js');
const { enclosingBrace, closingIndex, topLevel } = require('../source.js');

const TYPE = /(?:\btype|(["'])type\1)\s*:\s*(['"`])(\w+)\2/;
// common.type values of a state; any other "type" (a Modbus register type such as U16) is not one
const STATE_TYPES = new Set(['number', 'string', 'boolean', 'array', 'object', 'mixed', 'file', 'json']);
const flag = name => new RegExp(`(?:\\b${name}|(["'])${name}\\1)\\s*:\\s*(true|false)\\b`);
const READ = flag('read');
const WRITE = flag('write');
/** @type {['read' | 'write', RegExp][]} */
const FLAGS = [
    ['read', READ],
    ['write', WRITE],
];

module.exports = {
    code: 'PW5302',
    title: 'State type, read or write contradicts the role',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            for (const s of roleLiterals(scan)) {
                const rule = roleRule(s.value);
                const open = rule ? enclosingBrace(scan.bare, s.index) : -1;
                const close = open < 0 ? -1 : closingIndex(scan.bare, open);
                if (close < 0) {
                    continue;
                }
                const flat = topLevel(scan.code, scan.bare, open, close);
                const problems = [];
                const type = TYPE.exec(flat);
                if (rule.types && type && STATE_TYPES.has(type[3]) && !rule.types.includes(type[3])) {
                    problems.push(`type "${type[3]}" (expected ${rule.types.join(' or ')})`);
                }
                for (const [name, re] of FLAGS) {
                    const m = re.exec(flat);
                    if (name in rule && m && (m[2] === 'true') !== rule[name]) {
                        problems.push(`${name}: ${m[2]} (expected ${rule[name]})`);
                    }
                }
                if (problems.length) {
                    findings.push({
                        file,
                        line: s.line,
                        message: `Role "${s.value}" does not fit ${problems.join(', ')}. Visualisations rely on the role's type and access. Please change the role or the attributes.`,
                    });
                }
            }
        }
        return findings;
    },
};
