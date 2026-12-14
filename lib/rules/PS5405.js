'use strict';
const { closingIndex, topLevel, lineAt } = require('../source.js');

const CREATE =
    /\b(?:setObject(?:NotExists)?|extendObject|setForeignObject(?:NotExists)?|extendForeignObject|create(?:State|Channel|Device))(?:Async)?\s*\(/g;
const SANITISED = /\bFORBIDDEN_CHARS\b|\.replace(?:All)?\s*\(\s*\//;

module.exports = {
    code: 'PS5405',
    title: 'Dynamic object ids without sanitising',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan || SANITISED.test(scan.bare)) {
                continue;
            }
            for (const m of scan.bare.matchAll(CREATE)) {
                const open = m.index + m[0].length - 1;
                const close = closingIndex(scan.bare, open);
                if (close < 0) {
                    continue;
                }
                // split on bare: commas and "+" inside strings do not count
                const flat = topLevel(scan.bare, scan.bare, open, close);
                const comma = flat.indexOf(',');
                const first = flat.slice(0, comma < 0 ? flat.length : comma);
                const rawFirst = scan.code.slice(open + 1, open + 1 + first.length);
                if (/\$\{/.test(rawFirst) || /\+/.test(first)) {
                    findings.push({
                        file,
                        line: lineAt(scan.bare, m.index),
                        message:
                            'Object ids are built from variables here, and this file never sanitises them. Names from devices or users can contain characters that are not allowed in ids (spaces, dots, *, ?, quotes). Please replace this.FORBIDDEN_CHARS, dots and spaces, or restrict ids to [A-Za-z0-9_-].',
                    });
                    break;
                }
            }
        }
        return findings;
    },
};
