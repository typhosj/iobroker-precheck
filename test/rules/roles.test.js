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
