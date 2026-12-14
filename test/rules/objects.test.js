'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW5404 = require('../../lib/rules/PW5404.js');
const PW5406 = require('../../lib/rules/PW5406.js');

test('PW5404 reports object deletion without a custom check', () => {
    const files = adapter({
        'main.js': "await this.delObjectAsync('devices.' + id, { recursive: true });\nthis.delForeignObject(x);\n",
        'lib/clean.js':
            'const o = await this.getObjectAsync(id);\nif (!o.common.custom) await this.delObjectAsync(id);\n',
    });
    const findings = check(PW5404, files);
    assert.deepStrictEqual(
        findings.map(f => `${f.file}:${f.line}`),
        ['main.js:1'],
    );
    assert.match(findings[0].message, /2 calls/);
});

test('PW5404 ignores comments, strings and files without deletion', () => {
    const main = "// this.delObject(id)\nconst s = 'delObject(id)';\nthis.getObject(id);\n";
    assert.deepStrictEqual(check(PW5404, adapter({ 'main.js': main })), []);
    const keyed = "if (obj.common['custom']) return;\nawait this.delObjectAsync(id);\n";
    assert.deepStrictEqual(check(PW5404, adapter({ 'main.js': keyed })), []);
});

test('PW5406 reports writes to foreign system objects', () => {
    const main = [
        "await this.setForeignObjectAsync('system.adapter.admin.0', obj);",
        'this.extendForeignObject(`system.host.${host}`, { common: {} });',
        "await this.setForeignStateAsync('system.adapter.javascript.0.alive', true);",
        "await this.setForeignObjectAsync('system.adapter.' + other.namespace, obj);",
        '',
    ].join('\n');
    assert.deepStrictEqual(
        check(PW5406, adapter({ 'main.js': main })).map(f => f.line),
        [1, 2, 3, 4],
    );
});

test('PW5406 accepts the own instance object, reads and other ids', () => {
    const main = [
        'await this.extendForeignObjectAsync(`system.adapter.${this.namespace}`, { native });',
        "await this.setForeignObjectAsync('system.adapter.' + this.namespace, obj);",
        "adapter.extendForeignObject('system.adapter.' + adapter.namespace, { native });",
        "await this.extendForeignObjectAsync('system.adapter.demo.0', { native });",
        "await this.getForeignObjectAsync('system.adapter.admin.0');",
        "await this.setForeignStateAsync('alias.0.light', true);",
        'await this.setForeignObjectAsync(id, obj);',
        '',
    ].join('\n');
    assert.deepStrictEqual(check(PW5406, adapter({ 'main.js': main })), []);
});

test('PW5404 skips the admin UI but not adapter code in similar paths', () => {
    const del = 'await this.socket.delObject(scriptId);\n';
    const admin = adapter({ 'src-admin/src/App.tsx': del, 'admin/src/Tab.jsx': del });
    assert.deepStrictEqual(check(PW5404, admin), []);
    const backend = adapter({
        'src/main.ts': 'export class Demo {}\n',
        'src/admin/cleanup.ts': 'await this.delObjectAsync(id);\n',
        'lib/src-admin/cleanup.js': 'await this.delObjectAsync(id);\n',
    });
    assert.deepStrictEqual(
        check(PW5404, backend)
            .map(f => f.file)
            .sort(),
        ['lib/src-admin/cleanup.js', 'src/admin/cleanup.ts'],
    );
});
