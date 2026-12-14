'use strict';
const { lineAt } = require('../source.js');
const { ROLE_KEY_BEFORE, COMPARED_AFTER } = require('../roles.js');

// Section "Deprecated role aliases" of docs/en/dev/stateroles.md in ioBroker.docs, commit
// 6935f752f1 (2026-12-05), plus the roles struck through in the role lists of that file (the four
// value.* entries at the end). Not guarded by a test: refresh by hand when that file changes.
// Key: deprecated role, value: what to use instead.
const DEPRECATED = new Map([
    ['action.open', 'button.open.blind'],
    ['action.close', 'button.close.blind'],
    ['state.window', 'sensor.window'],
    ['state.door', 'sensor.door'],
    ['state.fire', 'sensor.alarm.fire'],
    ['state.alarm.fire', 'sensor.alarm.fire'],
    ['sensor.fire', 'sensor.alarm.fire'],
    ['indicator.fire', 'sensor.alarm.fire'],
    ['state.flood', 'sensor.alarm.flood'],
    ['state.alarm.flood', 'sensor.alarm.flood'],
    ['sensor.flood', 'sensor.alarm.flood'],
    ['indicator.flood', 'sensor.alarm.flood'],
    ['state.co', 'sensor.alarm.co'],
    ['state.alarm.co', 'sensor.alarm.co'],
    ['sensor.co', 'sensor.alarm.co'],
    ['motion', 'sensor.motion'],
    ['state.motion', 'sensor.motion'],
    ['state.light', 'sensor.light (read-only) or switch.light (read-write)'],
    ['state.active', 'sensor.switch'],
    ['indicator.battery', 'indicator.maintenance.lowbat'],
    ['indicator.maintenance.battery', 'indicator.maintenance.lowbat'],
    ['indicator.unreach', 'indicator.maintenance.unreach'],
    ['indicator.reachable', 'indicator.maintenance.unreach with the inverted value (true = device is NOT reachable)'],
    ['switch.active', 'switch'],
    ['switch.party', 'switch.mode.party'],
    ['switch.boost', 'switch.mode.boost'],
    ['switch.autofocus', 'switch.camera.autofocus'],
    ['switch.autowhitebalance', 'switch.camera.autowhitebalance'],
    ['switch.brightness', 'switch.camera.brightness'],
    ['switch.nightmode', 'switch.camera.nightmode'],
    ['level.thermostat', 'level.mode.thermostat'],
    ['value.latitude', 'value.gps.latitude'],
    ['value.longitude', 'value.gps.longitude'],
    ['value.elevation', 'value.gps.elevation'],
    ['value.radius', 'value.gps.radius'],
    ['value.accuracy', 'value.gps.accuracy'],
    ['value.brush', 'value.usage.brush'],
    ['value.brush.side', 'value.usage.brush.side'],
    ['value.sensors', 'value.usage.sensors'],
    ['media', 'media.mute'],
    ['value.date', 'value.time (a timestamp in ms) or text for a formatted date'],
    ['value.datetime', 'value.time (a timestamp in ms) or text for a formatted date'],
    ['value.power.consumption', 'value.energy.consumed'],
    ['value.power.production', 'value.energy.produced'],
]);

/**
 * The replacement for a deprecated role, null for any other value.
 *
 * @param {unknown} role
 * @returns {string | null}
 */
function deprecatedRoleReplacement(role) {
    if (typeof role !== 'string') {
        return null;
    }
    if (DEPRECATED.has(role)) {
        return /** @type {string} */ (DEPRECATED.get(role));
    }
    // the whole action.* namespace is an old spelling of button.*
    return /^action\.[a-z]/.test(role) ? `button.${role.slice('action.'.length)}` : null;
}

/** Only these count as a role outside a role: assignment: they are not common words. */
const isDistinctive = role => role.includes('.') && !role.startsWith('action.');

const IO_PACKAGE_ROLE = /"role"\s*:\s*"([^"\\]*)"/g;
const COMPARED_BEFORE = /(?:[=!]==?|\bcase)\s*$/;
// state ids that look like a role: value of another key, object key, first argument, joined with +
const ID_BEFORE = /(?:(?:[\w$]+|"[^"]*"|'[^']*')\s*:|[(+])\s*$/;
const ID_AFTER = /^\s*[:+]/;

const message = role =>
    `Deprecated state role "${role}". The type detector still accepts it, but new adapters must not use it. Please use ${deprecatedRoleReplacement(role)} instead.`;

module.exports = {
    code: 'PW5303',
    title: 'Deprecated state role',
    supersededBy: [],
    deprecatedRoleReplacement,
    check(repo) {
        const findings = [];
        const ioText = repo.ioPackageJson ? repo.read('io-package.json') : null;
        if (ioText) {
            for (const m of ioText.matchAll(IO_PACKAGE_ROLE)) {
                if (deprecatedRoleReplacement(m[1])) {
                    findings.push({ file: 'io-package.json', line: lineAt(ioText, m.index), message: message(m[1]) });
                }
            }
        }
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            for (const s of scan.strings) {
                if (!deprecatedRoleReplacement(s.value)) {
                    continue;
                }
                const before = scan.code.slice(Math.max(0, s.index - 40), s.index);
                const quote = scan.bare[s.index];
                const close = scan.bare.indexOf(quote, s.index + 1);
                const after = close < 0 ? '' : scan.code.slice(close + 1, close + 10);
                if (COMPARED_BEFORE.test(before) || COMPARED_AFTER.test(after)) {
                    continue;
                }
                const roleKey = ROLE_KEY_BEFORE.test(before);
                if (roleKey || (isDistinctive(s.value) && !ID_BEFORE.test(before) && !ID_AFTER.test(after))) {
                    findings.push({ file, line: s.line, message: message(s.value) });
                }
            }
        }
        return findings;
    },
};
