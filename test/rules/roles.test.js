'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const { roleRule } = require('../../lib/roles.js');
const PW5301 = require('../../lib/rules/PW5301.js');
const PW5302 = require('../../lib/rules/PW5302.js');

test('roleRule knows exact roles, wildcards and .setting.', () => {
    assert.ok(roleRule('indicator.maintenance.unreach'));
    assert.ok(roleRule('value.temperature'));
    assert.strictEqual(roleRule('temperature.value'), null);
    assert.strictEqual(roleRule('toString'), null);
});

test('PW5301 reports unknown role literals in the source', () => {
    const main = [
        "const a = { role: 'temperature', type: 'number' };",
        "obj.common.role = 'sensor.heat';",
        "const b = { role: 'value.temperature' };",
        "const c = { role: 'indicator.reachable' };",
        'const d = { role: `value.${kind}` };',
        "if (o.common.role === 'foo') {}",
        '',
    ].join('\n');
    assert.deepStrictEqual(
        check(PW5301, adapter({ 'main.js': main })).map(f => f.line),
        [1, 2],
    );
});

test('PW5302 reports type, read and write that contradict the role', () => {
    const main = [
        "const a = { role: 'switch', type: 'number', read: true, write: true };",
        "const b = { role: 'button', type: 'boolean', read: true, write: true };",
        "const c = { role: 'indicator', type: 'boolean', read: true, write: false };",
        "const d = { role: 'value', type: 'number', read: true, write: false, native: { write: true } };",
        "const e = { role: 'switch', type: t, read: r };",
        '',
    ].join('\n');
    const findings = check(PW5302, adapter({ 'main.js': main }));
    assert.deepStrictEqual(
        findings.map(f => f.line),
        [1, 2],
    );
    assert.match(findings[0].message, /type "number".*boolean/);
    assert.match(findings[1].message, /read: true/);
});

test('PW5301 skips channel, device and folder objects but not states', () => {
    const main = [
        "const a = { type: 'channel', common: { role: 'info' } };",
        "const b = { common: { role: 'thermostat' }, type: 'device' };",
        "const c = { type: 'folder', role: 'blind' };",
        "const d = { type: 'state', common: { role: 'info' } };",
        "const e = { common: { role: 'sensor.heat' } };",
        '',
    ].join('\n');
    assert.deepStrictEqual(
        check(PW5301, adapter({ 'main.js': main })).map(f => f.line),
        [4, 5],
    );
});

test('loading roles.js and PW0002 does not load RepoChecker internals', () => {
    const code =
        "require('./lib/roles.js');require('./lib/rules/PW5303.js');require('./lib/rules/PW0002.js');" +
        'process.exit(Object.keys(require.cache).some(k => /config_StateRoles|repochecker.lib.common/.test(k)) ? 1 : 0);';
    const r = require('node:child_process').spawnSync(process.execPath, ['-e', code], {
        cwd: require('node:path').join(__dirname, '..', '..'),
    });
    assert.strictEqual(r.status, 0);
});

test('PW5302 compares only ioBroker state types, not register or other types', () => {
    const main = [
        "const a = { reg: 5000, id: 'code', type: 'U16', role: 'value' };",
        "const b = { reg: 5003, type: 'S32', factor: 0.1, unit: 'kWh', role: 'value.energy' };",
        "const c = { role: 'switch', type: 'Number' };",
        "const d = { role: 'value', type: 'number' };",
        '',
    ].join('\n');
    assert.deepStrictEqual(check(PW5302, adapter({ 'main.js': main })), []);
});

test('PW5302 still reports state types and flags next to a foreign type', () => {
    const main = [
        "const a = { role: 'switch', type: 'json' };",
        "const b = { role: 'value', type: 'string' };",
        "const c = { role: 'button', type: 'U16', read: true, write: true };",
        '',
    ].join('\n');
    const findings = check(PW5302, adapter({ 'main.js': main }));
    assert.deepStrictEqual(
        findings.map(f => f.line),
        [1, 2, 3],
    );
    assert.doesNotMatch(findings[2].message, /type "U16"/);
    assert.match(findings[2].message, /read: true/);
});
