'use strict';
const { lineAt, closingIndex, topLevel } = require('../source.js');
const { ADMIN_SOURCE } = require('../repo.js');

// Properties of the adapter base class (js-controller AdapterClass) that js-controller sets or
// reads itself. Left out: values it only provides for the adapter (language, dateFormat,
// latitude, ...) and FORBIDDEN_CHARS, which some adapters copy for json2iob.
const BASE_PROPERTIES = [
    'adapterConfig',
    'adapterDir',
    'adapterReady',
    'common',
    'config',
    'connected',
    'host',
    'instance',
    'ioPack',
    'log',
    'name',
    'namespace',
    'oObjects',
    'oStates',
    'pack',
    'stop',
    'systemConfig',
    'terminated',
    'version',
];
const NAMES = BASE_PROPERTIES.join('|');
const ADAPTER_CLASS = /\bclass\s+[\w$]+\s+extends\s+(?:[\w$]+\.)?Adapter\s*(?:<[^{]*>)?\s*\{/g;
// this.connected = x, also += and ??=, not == or =>
const ASSIGNMENT = new RegExp(`\\bthis\\s*\\.\\s*(${NAMES})\\s*(?:[-+*/%&|^]|\\?\\?|&&|\\|\\|)?=(?![=>])`, 'g');
// a class field "connected = false;" or "private connected: boolean;", not "declare connected"
// and not a method "connected()"
const FIELD = new RegExp(
    `(?:^|[;{}\\n])[ \\t]*((?:(?:private|public|protected|readonly|override)\\s+)*)(${NAMES})\\s*[?!]?\\s*(?:[:=;]|$)`,
    'gm',
);

module.exports = {
    code: 'PW5115',
    title: 'Property of the adapter base class overwritten',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            if (ADMIN_SOURCE.test(file)) {
                continue;
            }
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            const { code, bare } = scan;
            // first line per property in this file
            const first = new Map();
            const note = (name, index) => {
                if (!first.has(name)) {
                    first.set(name, lineAt(bare, index));
                }
            };
            for (const m of bare.matchAll(ADAPTER_CLASS)) {
                const open = m.index + m[0].length - 1;
                const close = closingIndex(bare, open);
                if (close < 0) {
                    continue;
                }
                const body = bare.slice(0, close);
                ASSIGNMENT.lastIndex = open;
                for (let a; (a = ASSIGNMENT.exec(body));) {
                    note(a[1], a.index);
                }
                const fields = topLevel(code, bare, open, close);
                for (const f of fields.matchAll(FIELD)) {
                    note(f[2], open + 1 + f.index + f[0].indexOf(f[2]));
                }
            }
            for (const [name, line] of [...first].sort((a, b) => a[1] - b[1])) {
                findings.push({
                    file,
                    line,
                    message: `The adapter stores its own value in "this.${name}", a property of the adapter base class that js-controller sets and reads itself. Please use another name for the adapter's own value.`,
                });
            }
        }
        return findings;
    },
};
