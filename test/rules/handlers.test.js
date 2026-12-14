'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const { tokenize } = require('../../lib/source.js');
const { handlerBodies, stripLogCalls, isOnlyLogging } = require('../../lib/handlers.js');
const PW5403 = require('../../lib/rules/PW5403.js');
const PS5407 = require('../../lib/rules/PS5407.js');

const TEMPLATE = [
    'class Demo {',
    '    onStateChange(id, state) {',
    '        if (state) {',
    '            this.log.info(`state ${id} changed: ${state.val} (ack = ${state.ack})`);',
    '        } else {',
    '            this.log.info(`state ${id} deleted`);',
    '        }',
    '    }',
    '}',
    '',
].join('\n');

test('handlerBodies finds methods, listeners and adapter options', () => {
    const text = [
        'class A { async onStateChange(id: string, state: ioBroker.State | null): Promise<void> { x(); } }',
        "adapter.on('stateChange', (id, state) => { y(); });",
        'const o = { objectChange: async function (id, obj) { z(); } };',
        'class B { onMessage = async (obj) => { w(); }; }',
        'this.on("stateChange", this.onStateChange.bind(this));',
        '',
    ].join('\n');
    const scan = tokenize(text);
    assert.deepStrictEqual(
        handlerBodies(scan, 'stateChange').map(h => h.line),
        [1, 2],
    );
    assert.deepStrictEqual(
        handlerBodies(scan, 'objectChange').map(h => h.line),
        [3],
    );
    assert.deepStrictEqual(
        handlerBodies(scan, 'message').map(h => h.line),
        [4],
    );
});

test('isOnlyLogging recognises the create-adapter template and real code', () => {
    const scan = tokenize(TEMPLATE);
    const [h] = handlerBodies(scan, 'stateChange');
    const stripped = stripLogCalls(scan.bare);
    assert.ok(isOnlyLogging(stripped.slice(h.start, h.end)));
    assert.ok(isOnlyLogging(''));
    assert.ok(!isOnlyLogging(stripLogCalls(tokenize('if (!state) return; this.handle(id);').bare)));
});

test('PW5403 reports a handler without any ack check', () => {
    const main =
        'class A {\n    onStateChange(id, state) {\n        if (!state) return;\n        this.apply(id, state.val);\n    }\n}\n';
    assert.deepStrictEqual(
        check(PW5403, adapter({ 'main.js': main })).map(f => `${f.file}:${f.line}`),
        ['main.js:2'],
    );
});

test('PW5403 accepts an ack check anywhere, delegation, the template and ack keys', () => {
    const own = 'class A { onStateChange(id, state) { if (!state || state.ack) return; this.apply(id); } }\n';
    assert.deepStrictEqual(check(PW5403, adapter({ 'main.js': own })), []);
    const delegated = adapter({
        'main.js': 'class A { onStateChange(id, state) { this.handler.handle(id, state); } }\n',
        'lib/handler.js': 'exports.handle = (id, { val, ack }) => { if (ack) return; };\n',
    });
    assert.deepStrictEqual(check(PW5403, delegated), []);
    assert.deepStrictEqual(check(PW5403, adapter({ 'main.js': TEMPLATE })), []);
    const keyOnly = 'class A { onStateChange(id, state) { this.setState(id, { val: 1, ack: true }); } }\n';
    assert.strictEqual(check(PW5403, adapter({ 'main.js': keyOnly })).length, 1);
});

test('PS5407 reports handlers that only log', () => {
    const main = `${
        TEMPLATE
    }adapter.on('message', obj => { console.log(obj); });\nadapter.on('objectChange', (id, obj) => {});\n`;
    assert.deepStrictEqual(
        check(PS5407, adapter({ 'main.js': main })).map(f => f.line),
        [2, 10, 11],
    );
    const real =
        "adapter.on('message', obj => { if (obj.command === 'x') this.sendTo(obj.from, obj.command, 1, obj.callback); });\n";
    assert.deepStrictEqual(check(PS5407, adapter({ 'main.js': real })), []);
});

test('handlers: only the adapter own events count, not those of other emitters', () => {
    const foreign = "noble.on('stateChange', state => { log(state); });\nws.on('message', d => this.log.debug(d));\n";
    assert.deepStrictEqual(handlerBodies(tokenize(foreign), 'stateChange'), []);
    assert.deepStrictEqual(handlerBodies(tokenize(foreign), 'message'), []);
    assert.deepStrictEqual(check(PS5407, adapter({ 'main.js': foreign })), []);
    const own =
        "adapter.on('stateChange', (id, s) => { y(); });\nthis.on('message', o => { z(); });\nthis.adapter.on('objectChange', (id, o) => { w(); });\n";
    const scan = tokenize(own);
    assert.strictEqual(handlerBodies(scan, 'stateChange').length, 1);
    assert.strictEqual(handlerBodies(scan, 'message').length, 1);
    assert.strictEqual(handlerBodies(scan, 'objectChange').length, 1);
});

test('PS5407 lists findings of every file in line order', () => {
    const files = {
        'main.js': "adapter.on('message', o => {});\nadapter.on('objectChange', (i, o) => {});\n",
        'lib/a.js': "adapter.on('objectChange', (i, o) => {});\nadapter.on('message', o => {});\n",
    };
    const found = check(PS5407, adapter(files)).map(f => `${f.file}:${f.line}`);
    assert.deepStrictEqual(
        found.filter(x => x.startsWith('lib/')),
        ['lib/a.js:1', 'lib/a.js:2'],
    );
    assert.deepStrictEqual(
        found.filter(x => x.startsWith('main')),
        ['main.js:1', 'main.js:2'],
    );
});

test('PW5403 skips React components of the admin UI', () => {
    const component =
        'class Environments extends Component {\n    private readonly onStateChange = (): void => {\n        this.reload();\n    };\n}\n';
    const files = adapter({
        'main.js': 'class A { onStateChange(id, state) { if (!state || state.ack) return; this.apply(id); } }\n',
        'src-admin/src/Environments.tsx': component,
        'admin/src/Tab.jsx': component,
    });
    assert.deepStrictEqual(check(PW5403, files), []);
});

test('PW5403 is not silenced by an ack read in the admin UI', () => {
    const files = adapter({
        'main.js': 'class A {\n    onStateChange(id, state) {\n        this.apply(id, state.val);\n    }\n}\n',
        'src-admin/src/App.tsx': 'const onChange = (id, state) => { if (state.ack) setValue(state.val); };\n',
    });
    assert.deepStrictEqual(
        check(PW5403, files).map(f => `${f.file}:${f.line}`),
        ['main.js:2'],
    );
});
