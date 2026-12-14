'use strict';
const { escapeRegExp } = require('../helpers.js');

const CALL = /\b(?:setForeignObject(?:NotExists)?|extendForeignObject|setForeignState)(?:Async)?\s*\(\s*$/;
const SYSTEM = /^system\.(?:adapter|host)\./;
const OWN_TEMPLATE = /^`system\.adapter\.\$\{\s*(?:this|adapter)\.namespace\s*\}/;
const OWN_CONCATENATED = /^\s*\+\s*(?:this|adapter)\.namespace\b/;

module.exports = {
    code: 'PW5406',
    title: 'Write to a foreign system object',
    supersededBy: [],
    check(repo) {
        const own = repo.adapterName ? new RegExp(`^system\\.adapter\\.${escapeRegExp(repo.adapterName)}\\.`) : null;
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            for (const s of scan.strings) {
                // Known limit: only the 60 characters before the literal are searched for the call.
                if (
                    !SYSTEM.test(s.value) ||
                    (own && own.test(s.value)) ||
                    OWN_TEMPLATE.test(scan.code.slice(s.index, s.index + 60)) ||
                    (s.value === 'system.adapter.' &&
                        OWN_CONCATENATED.test(scan.code.slice(s.index + s.value.length + 2, s.index + 80))) ||
                    !CALL.test(scan.code.slice(Math.max(0, s.index - 60), s.index))
                ) {
                    continue;
                }
                findings.push({
                    file,
                    line: s.line,
                    message: `"${s.value.slice(0, 60)}" belongs to js-controller or another adapter. Writing it can break that instance or the host. Please leave system objects alone, or use the documented API (sendTo, sendToHost).`,
                });
            }
        }
        return findings;
    },
};
