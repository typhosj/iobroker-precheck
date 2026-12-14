'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW5115 = require('../../lib/rules/PW5115.js');

const inClass = body =>
    `const utils = require('@iobroker/adapter-core');\nclass Demo extends utils.Adapter {\n${body}\n}\n`;
const names = findings => findings.map(f => f.message.match(/"this\.(\w+)"/)[1]);

test('PW5115 reports assignments to base class properties inside the adapter class', () => {
    const main = inClass(
        [
            '    updateConnection(ok) {',
            '        this.connected = ok;',
            '        this.log = console;',
            '        this.connected = !ok;',
            '        this.config ??= {};',
            '    }',
        ].join('\n'),
    );
    const findings = check(PW5115, adapter({ 'main.js': main }));
    assert.deepStrictEqual(names(findings), ['connected', 'log', 'config']);
    assert.deepStrictEqual(
        findings.map(f => f.line),
        [4, 5, 7],
    );
});

test('PW5115 reports class fields with these names in TypeScript and JavaScript', () => {
    const main = inClass('    private connected: boolean;\n    terminated = false;\n    readonly version?: string;');
    assert.deepStrictEqual(names(check(PW5115, adapter({ 'src/main.ts': main }))), [
        'connected',
        'terminated',
        'version',
    ]);
});

test('PW5115 accepts reads, comparisons, members, other names and declare fields', () => {
    const main = inClass(
        [
            '    declare connected: boolean;',
            '    static version = "1";',
            '    deviceConnected = false;',
            '    connected2 = 1;',
            '    async onReady() {',
            '        if (this.connected === true || this.connected == false) {}',
            '        this.config.host = "x";',
            '        this.deviceConnected = this.connected;',
            '        const f = () => this.log;',
            '        // this.connected = true;',
            '        this.log.info("this.connected = true");',
            '    }',
            '    connected() {}',
        ].join('\n'),
    );
    assert.deepStrictEqual(check(PW5115, adapter({ 'main.ts': main })), []);
});

test('PW5115 looks only into classes that extend Adapter', () => {
    const main = 'class Client extends EventEmitter {\n    connect() {\n        this.connected = true;\n    }\n}\n';
    assert.deepStrictEqual(check(PW5115, adapter({ 'lib/client.js': main })), []);
    const core = 'class Demo extends Adapter {\n    a() { this.connected = 1; }\n}\n';
    assert.strictEqual(check(PW5115, adapter({ 'main.js': core })).length, 1);
});

test('PW5115 skips admin sources and survives broken classes', () => {
    const files = adapter({
        'src-admin/src/App.js': inClass('    a() { this.connected = 1; }'),
        'main.js': 'class Demo extends utils.Adapter {\n    a() { this.connected = 1;\n',
    });
    assert.deepStrictEqual(check(PW5115, files), []);
});
