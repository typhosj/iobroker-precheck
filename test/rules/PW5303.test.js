'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW5303 = require('../../lib/rules/PW5303.js');
const { deprecatedRoleReplacement } = PW5303;

const where = findings => findings.map(f => `${f.file}:${f.line}`);

test('deprecatedRoleReplacement knows exact roles and the action namespace', () => {
    assert.match(deprecatedRoleReplacement('indicator.reachable') || '', /indicator\.maintenance\.unreach.*invert/);
    assert.strictEqual(deprecatedRoleReplacement('switch.boost'), 'switch.mode.boost');
    assert.strictEqual(deprecatedRoleReplacement('action.open'), 'button.open.blind');
    assert.match(deprecatedRoleReplacement('action.play') || '', /button/);
    assert.strictEqual(deprecatedRoleReplacement('motion'), 'sensor.motion');
    for (const role of ['indicator.maintenance.unreach', 'button.play', 'action', 'actions.x', 'Indicator.reachable']) {
        assert.strictEqual(deprecatedRoleReplacement(role), null, role);
    }
    for (const value of ['', 'toString', '__proto__', undefined, null, 5, {}]) {
        assert.strictEqual(deprecatedRoleReplacement(value), null, String(value));
    }
});

test('PW5303 reports deprecated roles in io-package.json at their line', () => {
    const ioPackage =
        '{\n  "common": { "name": "demo" },\n  "native": {},\n  "instanceObjects": [\n' +
        '    { "_id": "info.online", "type": "state", "common": { "role": "indicator.reachable" } },\n' +
        '    { "_id": "info.ok", "type": "state", "common": { "role": "indicator.maintenance.unreach" } },\n' +
        '    { "_id": "door", "type": "state", "common": {\n      "role" : "state.door" } }\n  ]\n}\n';
    const findings = check(PW5303, adapter({ 'io-package.json': ioPackage }));
    assert.deepStrictEqual(where(findings), ['io-package.json:5', 'io-package.json:8']);
    assert.match(findings[1].message, /"state\.door".*sensor\.door/);
});

test('PW5303 reports deprecated role literals in the source, also passed to helpers', () => {
    const main = [
        "const a = { role: 'indicator.reachable', type: 'boolean' };",
        "obj.common.role = 'switch.boost';",
        "['available', stateDef('Available', 'boolean', 'value.latitude')],",
        "const b = { 'role': 'motion' };",
        'const c = { role: `action.play` };',
        '',
    ].join('\n');
    assert.deepStrictEqual(where(check(PW5303, adapter({ 'main.js': main }))), [
        'main.js:1',
        'main.js:2',
        'main.js:3',
        'main.js:4',
        'main.js:5',
    ]);
});

test('PW5303 ignores comparisons, comments, other words and other keys', () => {
    const main = [
        "if (obj.common.role === 'indicator.reachable') { migrate(); }",
        "if ('indicator.reachable' !== role) {}",
        "switch (role) { case 'switch.boost': break; }",
        '// up to 1.2 the role was indicator.reachable',
        "const kind = 'motion';",
        "const deviceRole = { role2: 'media', type: 'media' };",
        "emit('action.play');",
        "const ok = { role: 'indicator.maintenance.unreach' };",
        "log.info('role indicator.reachable is deprecated');",
        '',
    ].join('\n');
    assert.deepStrictEqual(check(PW5303, adapter({ 'main.js': main })), []);
});

test('PW5303 ignores state ids that look like a deprecated role', () => {
    const main = [
        "const tile = { stateId: 'sensor.flood', key: 'flood' };",
        "const defs = { 'sensor.flood': { common: { role: 'sensor.alarm.flood' } } };",
        "await this.setStateAsync('state.door', true, true);",
        "const id = 'value.latitude' + suffix;",
        "const id2 = prefix + 'value.longitude';",
        '',
    ].join('\n');
    assert.deepStrictEqual(check(PW5303, adapter({ 'main.js': main })), []);
});

test('PW5303 copes with a missing or unreadable io-package.json', () => {
    const { 'io-package.json': _omit, ...files } = adapter();
    assert.deepStrictEqual(check(PW5303, files), []);
    // invalid JSON is RepoChecker's finding; the rules skip the file
    const invalid = '{ "common": { "role": "indicator.reachable", } }';
    assert.deepStrictEqual(check(PW5303, adapter({ 'io-package.json': invalid })), []);
});

test('PW5303 reports the roles struck through in the role lists of stateroles.md', () => {
    const main = [
        "const a = { role: 'value.datetime', type: 'number' };",
        "doAttribute(id, 'ON_DURATION_CFG.timestamp', value, 'value.datetime', 'timestamp');",
        "const b = { role: 'value.date' };",
        "const c = { role: 'value.power.consumption', unit: 'Wh' };",
        "const d = { 'role': 'value.power.production' };",
        '',
    ].join('\n');
    const findings = check(PW5303, adapter({ 'main.js': main }));
    assert.deepStrictEqual(where(findings), ['main.js:1', 'main.js:2', 'main.js:3', 'main.js:4', 'main.js:5']);
    assert.match(findings[0].message, /"value\.datetime".*value\.time/);
    assert.match(findings[3].message, /value\.energy\.consumed/);
    assert.match(findings[4].message, /value\.energy\.produced/);
});

test('PW5303 keeps the current neighbours of the struck-through roles', () => {
    const main = [
        "const a = { role: 'value.time', type: 'number' };",
        "const b = { role: 'value.power', unit: 'W' };",
        "const c = { role: 'value.energy.consumed' };",
        "const d = { role: 'value.dates' };",
        "const e = { role: 'value.datetime.local' };",
        "const f = { role: 'Value.datetime' };",
        "if (obj.common.role === 'value.datetime') { migrate(); }",
        "const id = 'value.date' + suffix;",
        '',
    ].join('\n');
    assert.deepStrictEqual(check(PW5303, adapter({ 'main.js': main })), []);
});
