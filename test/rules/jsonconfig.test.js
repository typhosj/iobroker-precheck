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

const PW5503 = require('../../lib/rules/PW5503.js');
const { tableColumns } = require('../../lib/jsonconfig.js');

/** An adapter whose jsonConfig panel holds the given items and whose io-package has encryptedNative. */
function secrets(items, encryptedNative) {
    const files = config(items);
    files['io-package.json'] = { ...files['io-package.json'], encryptedNative, protectedNative: encryptedNative };
    return files;
}

const apiKeys = (column = { type: 'text', attr: 'key' }, extra = {}) => ({
    apiKeys: {
        type: 'table',
        ...extra,
        items: [column, { type: 'number', attr: 'yearStart' }],
    },
});

test('tableColumns lists the columns of tables and accordions with their table and line', () => {
    const repo = makeRepo(
        config({
            host: { type: 'text' },
            apiKeys: { type: 'table', items: [{ type: 'text', attr: 'key' }] },
            rooms: { type: 'accordion', attr: 'roomList', items: [{ type: 'text', attr: 'name' }] },
        }),
    );
    assert.deepStrictEqual(
        tableColumns(repo).map(c => [c.table, c.attr, c.line]),
        [
            ['apiKeys', 'key', 12],
            ['roomList', 'name', 22],
        ],
    );
});

test('PW5503 reports a secret column whose path is not in encryptedNative', () => {
    const findings = check(PW5503, secrets(apiKeys(), ['password']));
    assert.strictEqual(findings.length, 1);
    assert.strictEqual(findings[0].file, 'admin/jsonConfig.json');
    assert.strictEqual(findings[0].line, 9);
    assert.match(findings[0].message, /"apiKeys\.key" is not in encryptedNative/);
    assert.doesNotMatch(findings[0].message, /deprecated|itself/);
});

test('PW5503 accepts the column path in encryptedNative', () => {
    assert.deepStrictEqual(check(PW5503, secrets(apiKeys(), ['apiKeys.key'])), []);
});

test('PW5503 does not take the table name in encryptedNative for its columns', () => {
    const findings = check(PW5503, secrets(apiKeys(), ['apiKeys']));
    assert.strictEqual(findings.length, 1);
    assert.match(findings[0].message, /Listing "apiKeys" itself encrypts only rows that are strings/);
});

test('PW5503 reports a column encrypted by the deprecated encryptedAttributes', () => {
    const items = apiKeys({ type: 'text', attr: 'code' }, { encryptedAttributes: ['code'] });
    const findings = check(PW5503, secrets(items, []));
    assert.strictEqual(findings.length, 1);
    assert.match(findings[0].message, /"apiKeys\.code"[\s\S]*encryptedAttributes is deprecated/);
});

test('PW5503 takes password fields and secret names in any table or accordion', () => {
    const items = {
        cameras: { type: 'table', items: [{ type: 'password', attr: 'pass' }, { attr: 'apiToken' }] },
        accounts: { type: 'accordion', attr: 'logins', items: [{ type: 'text', attr: 'userPassword' }] },
    };
    assert.deepStrictEqual(
        check(PW5503, secrets(items, ['cameras.pass'])).map(f => f.message.match(/"([\w.]+)" is not/)[1]),
        ['cameras.apiToken', 'logins.userPassword'],
    );
});

test('PW5503 takes a generic key column only when the table or its caption names a secret', () => {
    const devices = title => ({ devices: { type: 'table', items: [{ type: 'text', attr: 'key', title }] } });
    assert.strictEqual(check(PW5503, secrets(devices('Encryption key'), [])).length, 1);
    assert.strictEqual(check(PW5503, secrets(devices({ en: 'API key', de: 'API-Schlüssel' }), [])).length, 1);
    assert.deepStrictEqual(check(PW5503, secrets(devices('Key (a-z, 0-9, _)'), [])), []);
    const mapping = { mapping: { type: 'table', items: [{ type: 'text', attr: 'value' }] } };
    assert.deepStrictEqual(check(PW5503, secrets(mapping, [])), []);
});

test('PW5503 skips columns that are no strings and fields outside tables', () => {
    const items = {
        password: { type: 'password' },
        rules: {
            type: 'table',
            items: [
                { type: 'checkbox', attr: 'pin' },
                { type: 'number', attr: 'pin' },
                { type: 'select', attr: 'token' },
                { type: 'text', attr: 'tokenName' },
            ],
        },
    };
    assert.deepStrictEqual(check(PW5503, secrets(items, [])), []);
});

test('PW5503 reports a column once even when the table is in two tabs', () => {
    const text = JSON.stringify({
        type: 'tabs',
        items: { a: { type: 'panel', items: apiKeys() }, b: { type: 'panel', items: apiKeys() } },
    });
    const files = adapter({ 'admin/jsonConfig.json': text });
    assert.strictEqual(check(PW5503, files).length, 1);
});

test('PW5503 survives odd input', () => {
    const odd = [
        { type: 'table', items: 'key' },
        { type: 'table', encryptedAttributes: 'key', items: [null, 5, { attr: 7 }, { type: 'text', attr: 'secret' }] },
        { type: 'accordion', attr: 3, items: [{ type: 'text', attr: 'token' }] },
    ];
    const files = adapter({ 'admin/jsonConfig.json': { type: 'panel', items: { a: odd[0], b: odd[1], c: odd[2] } } });
    files['io-package.json'] = { ...files['io-package.json'], encryptedNative: 'b.secret' };
    assert.deepStrictEqual(
        check(PW5503, files).map(f => f.message.match(/"([\w.]+)" is not/)[1]),
        ['b.secret', 'c.token'],
    );
    assert.deepStrictEqual(check(PW5503, adapter({ 'admin/jsonConfig.json': '{ broken' })), []);
    // without a readable encryptedNative the column counts as not encrypted
    assert.strictEqual(check(PW5503, { ...config(apiKeys()), 'io-package.json': '[1]' }).length, 1);
});

test('PW5503 is a warning, it can flag a column that holds no secret', () => {
    assert.strictEqual(PW5503.code, 'PW5503');
});
