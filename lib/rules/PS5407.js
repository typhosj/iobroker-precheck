'use strict';
const { handlerBodies, stripLogCalls, isOnlyLogging } = require('../handlers.js');

const EVENTS = /** @type {const} */ (['stateChange', 'objectChange', 'message']);
const NAME = { stateChange: 'onStateChange', objectChange: 'onObjectChange', message: 'onMessage' };

module.exports = {
    code: 'PS5407',
    title: 'Event handler without effect',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            const own = [];
            const stripped = stripLogCalls(scan.bare);
            for (const event of EVENTS) {
                for (const h of handlerBodies(scan, event)) {
                    if (isOnlyLogging(stripped.slice(h.start, h.end))) {
                        own.push({
                            file,
                            line: h.line,
                            message: `${NAME[event]} only logs or is empty. A registered handler without effect costs events and confuses readers. Please remove it and its registration, or implement it.`,
                        });
                    }
                }
            }
            findings.push(...own.sort((a, b) => a.line - b.line));
        }
        return findings;
    },
};
