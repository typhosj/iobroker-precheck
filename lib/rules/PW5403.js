'use strict';
const { handlerBodies, stripLogCalls, isOnlyLogging } = require('../handlers.js');
const { ADMIN_SOURCE } = require('../repo.js');

// a read of ack: state.ack, { ack } destructuring; "ack:" as object key does not count
// Known limit: state['ack'] and a destructured, renamed ack ({ ack: a }) are missed.
const ACK_READ = /\back\b(?!\s*:)/;

module.exports = {
    code: 'PW5403',
    title: 'onStateChange without an ack check',
    supersededBy: [],
    check(repo) {
        let handler = null;
        // a React component of the admin UI can have its own onStateChange: not the adapter's
        for (const file of repo.sourceFiles.filter(f => !ADMIN_SOURCE.test(f))) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            const stripped = stripLogCalls(scan.bare);
            if (ACK_READ.test(stripped)) {
                return [];
            }
            for (const h of handlerBodies(scan, 'stateChange')) {
                if (!handler && !isOnlyLogging(stripped.slice(h.start, h.end))) {
                    handler = { file, line: h.line };
                }
            }
        }
        return handler
            ? [
                  {
                      ...handler,
                      message:
                          'onStateChange never looks at state.ack. Confirmed values (ack: true) and commands (ack: false) are then handled alike, and the adapter can react to its own updates. Please process commands only when ack is false, and foreign values only when ack is true.',
                  },
              ]
            : [];
    },
};
