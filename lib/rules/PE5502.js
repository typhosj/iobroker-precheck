'use strict';
const { intervalFields } = require('../jsonconfig.js');

// Largest delay setTimeout/setInterval accept; larger values fire immediately.
const TIMER_LIMIT_MS = 2147483647;

/**
 * Unit from the end of the attribute name; the token must start at a word boundary (camelCase
 * or after _ or -), so names like "pollTerms" or "timeoutms" give no unit. A bare "Min" is ambiguous (minimum or minutes) and
 * gives no unit.
 *
 * @param {string} attr
 */
function unitOf(attr) {
    if (/(?:[a-z0-9](?:Ms|Millis|Milliseconds)|[_-](?:ms|millis|milliseconds))$/.test(attr)) {
        return { factor: 1, name: 'ms' };
    }
    if (/(?:[a-z0-9](?:Sec|Secs|Seconds)|[_-](?:s|sec|secs|seconds))$/.test(attr)) {
        return { factor: 1000, name: 'seconds' };
    }
    if (/(?:[a-z0-9](?:Mins|Minutes)|[_-](?:min|mins|minutes))$/.test(attr)) {
        return { factor: 60000, name: 'minutes' };
    }
    if (/(?:[a-z0-9]Hours|[_-](?:h|hours))$/.test(attr)) {
        return { factor: 3600000, name: 'hours' };
    }
    return null;
}

module.exports = {
    code: 'PE5502',
    title: 'Interval maximum exceeds the timer limit',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const { file, attr, item, line } of intervalFields(repo)) {
            const unit = unitOf(attr);
            if (!unit || typeof item.max !== 'number') {
                continue;
            }
            const ms = item.max * unit.factor;
            if (ms > TIMER_LIMIT_MS) {
                findings.push({
                    file,
                    line,
                    message: `jsonConfig field "${attr}" allows up to ${item.max} ${unit.name} (${ms} ms), more than the timer limit of ${TIMER_LIMIT_MS} ms (about 24.8 days); Node.js then fires the timer at once. Please lower max.`,
                });
            }
        }
        return findings;
    },
};
