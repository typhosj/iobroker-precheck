'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check, makeRepo } = require('../helpers.js');
const { intervalFields } = require('../../lib/jsonconfig.js');
const PW5501 = require('../../lib/rules/PW5501.js');
const PW5502 = require('../../lib/rules/PW5502.js');

const config = items => adapter({ 'admin/jsonConfig.json': { type: 'panel', items } });

test('intervalFields finds number items by key and by attr, with line numbers', () => {
    const repo = makeRepo(
        adapter({
            'admin/jsonConfig.json': {
                type: 'panel',
                items: {
                    pollInterval: { type: 'number', min: 1, max: 60 },
                    host: { type: 'text' },
                    devices: { type: 'table', items: [{ attr: 'timeoutMs', type: 'number' }] },
                },
            },
        }),
    );
    const fields = intervalFields(repo);
    assert.deepStrictEqual(
        fields.map(f => [f.attr, f.line]),
        [
            ['pollInterval', 4],
            ['timeoutMs', 16],
        ],
    );
});

test('intervalFields reports fields with the same attribute at their own lines', () => {
    const text = [
        '{',
        '    "type": "tabs",',
        '    "items": {',
        '        "tab1": { "type": "panel", "items": {',
        '            "reminderInterval": { "type": "number", "min": 1, "max": 60 }',
        '        } },',
        '        "tab2": { "type": "panel", "items": {',
        '            "reminderInterval": { "type": "number", "min": 1, "max": 60 },',
        '            "list": { "type": "table", "items": [',
        '                { "attr": "pollMs", "type": "number" },',
        '                { "attr": "pollMs", "type": "number" }',
        '            ] }',
        '        } }',
        '    }',
        '}',
    ].join('\n');
    const repo = makeRepo(adapter({ 'admin/jsonConfig.json': text }));
    assert.deepStrictEqual(
        intervalFields(repo).map(f => [f.attr, f.line]),
        [
            ['reminderInterval', 5],
            ['reminderInterval', 8],
            ['pollMs', 10],
            ['pollMs', 11],
        ],
    );
});

test('intervalFields does not take a longer name or a label text for the attribute', () => {
    const text = [
        '{',
        '    "type": "panel",',
        '    "items": {',
        '        "socket_timeout": { "type": "text" },',
        '        "host": { "type": "text", "label": "timeout: see below" },',
        '        "timeout": { "type": "number", "min": 1, "max": 60 }',
        '    }',
        '}',
    ].join('\n');
    const repo = makeRepo(adapter({ 'admin/jsonConfig.json': text }));
    assert.deepStrictEqual(
        intervalFields(repo).map(f => [f.attr, f.line]),
        [['timeout', 6]],
    );
});

test('intervalFields reads JSON5 and skips invalid files', () => {
    const json5 = "{ type: 'panel', items: { // comment\n refreshDelay: { type: 'number', }, }, }";
    const repo = makeRepo(adapter({ 'admin/jsonConfig.json5': json5, 'admin/jsonCustom.json': '{ broken' }));
    assert.deepStrictEqual(
        intervalFields(repo).map(f => [f.file, f.attr, f.line]),
        [['admin/jsonConfig.json5', 'refreshDelay', 2]],
    );
});

test('PW5501 reports missing min or max', () => {
    const findings = check(PW5501, config({ pollInterval: { type: 'number', min: 10 } }));
    assert.strictEqual(findings.length, 1);
    assert.strictEqual(findings[0].file, 'admin/jsonConfig.json');
    assert.match(findings[0].message, /"pollInterval" has no max/);
    assert.match(check(PW5501, config({ pollInterval: { type: 'number' } }))[0].message, /no min and max/);
});

test('PW5501 accepts bounded fields and ignores other names and types', () => {
    assert.deepStrictEqual(check(PW5501, config({ pollInterval: { type: 'number', min: 10, max: 3600 } })), []);
    assert.deepStrictEqual(check(PW5501, config({ port: { type: 'number' } })), []);
    assert.deepStrictEqual(check(PW5501, config({ pollInterval: { type: 'text' } })), []);
    assert.deepStrictEqual(check(PW5501, adapter()), []);
});

test('PW5502 reports a maximum above the timer limit when the unit is known', () => {
    assert.deepStrictEqual(check(PW5502, config({ pollIntervalSec: { type: 'number', min: 1, max: 2147483 } })), []);
    const over = check(PW5502, config({ pollIntervalSec: { type: 'number', min: 1, max: 2147484 } }));
    assert.strictEqual(over.length, 1);
    assert.match(over[0].message, /allows up to 2147484 seconds \(2147484000 ms\)/);
    assert.deepStrictEqual(check(PW5502, config({ intervalMinutes: { type: 'number', max: 35791 } })), []);
    assert.strictEqual(check(PW5502, config({ intervalMinutes: { type: 'number', max: 35792 } })).length, 1);
    assert.strictEqual(check(PW5502, config({ timeoutMs: { type: 'number', max: 2147483648 } })).length, 1);
    assert.strictEqual(check(PW5502, config({ refresh_h: { type: 'number', max: 596 } })).length, 0);
    assert.strictEqual(check(PW5502, config({ refresh_h: { type: 'number', max: 597 } })).length, 1);
    assert.deepStrictEqual(check(PW5502, config({ pollSeconds: { type: 'number', max: 2147483 } })), []);
    assert.strictEqual(check(PW5502, config({ pollSeconds: { type: 'number', max: 2147484 } })).length, 1);
    assert.deepStrictEqual(check(PW5502, config({ poll_s: { type: 'number', max: 2147483 } })), []);
    assert.strictEqual(check(PW5502, config({ poll_s: { type: 'number', max: 2147484 } })).length, 1);
});

test('PW5502 is silent for unknown units and missing max', () => {
    assert.deepStrictEqual(check(PW5502, config({ pollInterval: { type: 'number', max: 1e12 } })), []);
    assert.deepStrictEqual(check(PW5502, config({ pollIntervalMin: { type: 'number', max: 1e12 } })), []);
    assert.deepStrictEqual(check(PW5502, config({ pollIntervalSec: { type: 'number' } })), []);
});

test('PW5502 only takes a unit token at a word boundary', () => {
    for (const attr of ['pollTerms', 'refreshItems', 'delaypersec', 'timeoutms']) {
        assert.deepStrictEqual(check(PW5502, config({ [attr]: { type: 'number', max: 1e15 } })), [], attr);
    }
    for (const attr of ['pollIntervalMs', 'poll_interval_s', 'refreshMinutes', 'timeout_h']) {
        assert.strictEqual(check(PW5502, config({ [attr]: { type: 'number', max: 1e15 } })).length, 1, attr);
    }
    assert.deepStrictEqual(check(PW5502, config({ pollIntervalMin: { type: 'number', max: 1e15 } })), []);
});

test('PW5502 is a warning, it can flag a correct field', () => {
    assert.strictEqual(PW5502.code, 'PW5502');
});
