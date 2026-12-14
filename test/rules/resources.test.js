'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW5114 = require('../../lib/rules/PW5114.js');

const where = findings => findings.map(f => `${f.file}:${f.line}`).sort();

/** io-package.json of the demo adapter with extra common and native entries */
const ioPackage = (common = {}, native = {}) => ({
    common: { name: 'demo', version: '0.1.0', ...common },
    native,
});
const SERVER = "const http = require('node:http');\nconst server = http.createServer(handler);\n";

test('PW5114 reports a TCP server on a port other than native.port', () => {
    const main = `${SERVER}server.listen(this.webPort, this.config.bind);\n`;
    const files = adapter({
        'io-package.json': ioPackage({}, { port: 10000, bind: '0.0.0.0', webPort: 8095 }),
        'main.js': main,
    });
    const findings = check(PW5114, files);
    assert.deepStrictEqual(where(findings), ['main.js:3']);
    assert.match(findings[0].message, /tcpPort.*declareUsedResources: true.*registerUsedResource\('tcpPort'/);
    // without native.port, js-controller derives nothing, whatever the listen argument is called
    const noNative = adapter({ 'main.js': `${SERVER}server.listen(this.config.port);\n` });
    assert.deepStrictEqual(where(check(PW5114, noNative)), ['main.js:3']);
    const express = adapter({ 'main.js': 'const app = express();\napp.listen(8080, () => {});\n' });
    assert.deepStrictEqual(where(check(PW5114, express)), ['main.js:2']);
});

test('PW5114 accepts native.port servers, system ports and listen calls that are no server', () => {
    const nativePort = ioPackage({}, { port: 8082, bind: '0.0.0.0' });
    const cases = {
        'native.port': [nativePort, `${SERVER}server.listen(this.config.port, this.config.bind);\n`],
        'native.port with a cast': [nativePort, `${SERVER}this.server.listen(this.adapter.config.port as number);\n`],
        'own copy of native.port': [nativePort, `${SERVER}server.listen(this.port);\n`],
        'port 0': [ioPackage(), `${SERVER}server.listen(0, '127.0.0.1');\n`],
        'no argument': [ioPackage(), `${SERVER}server.listen();\n`],
        'event emitter': [ioPackage(), "client.listen(raw => this.onMessage(raw));\nthis.listen('MapData', v => v);\n"],
        'listen without a server': [ioPackage(), 'session.listen(this.port);\n'],
        declared: [
            ioPackage({ declareUsedResources: true }),
            `${SERVER}server.listen(8095);\ntry {\n    await this.registerUsedResource('tcpPort', { port: 8095 });\n} catch {\n    // older js-controller\n}\n`,
        ],
        comment: [ioPackage(), "// http.createServer(h).listen(8080);\nconst s = 'express().listen(80)';\n"],
    };
    for (const [name, [io, main]] of Object.entries(cases)) {
        const findings = check(PW5114, adapter({ 'io-package.json': io, 'src/main.ts': 'x', 'main.js': main }));
        assert.deepStrictEqual(findings, [], name);
    }
});

test('PW5114 reports UDP ports, serial ports and hardware modules once per type', () => {
    const files = adapter({
        'main.js': [
            "const dgram = require('node:dgram');",
            "const socket = dgram.createSocket('udp4');",
            'socket.bind(41234);',
            "const { SerialPort } = require('serialport');",
            'const port = new SerialPort({ path: this.config.device, baudRate: 9600 });',
            "const noble = require('@stoprocent/noble');",
            '',
        ].join('\n'),
        'lib/udp.js':
            "import dgram from 'dgram';\nconst s = dgram.createSocket({ type: 'udp4' });\ns.bind({ port: this.port });\n",
        'lib/hid.js': "import HID from 'node-hid';\nconst Gpio = require('onoff').Gpio;\n",
    });
    const findings = check(PW5114, files);
    const byType = Object.fromEntries(
        findings.map(f => [(/type (\w+)/.exec(f.message) || [])[1], `${f.file}:${f.line}`]),
    );
    assert.deepStrictEqual(byType, {
        udpPort: 'lib/udp.js:3',
        serialPort: 'main.js:5',
        bluetooth: 'main.js:6',
        usb: 'lib/hid.js:1',
        gpio: 'lib/hid.js:2',
    });
    assert.match(findings.find(f => /udpPort/.test(f.message)).message, /and in 1 more file/);
});

test('PW5114 accepts shared and system-chosen UDP ports, Function.bind and look-alike modules', () => {
    const cases = {
        reuseAddr:
            "const dgram = require('dgram');\nconst s = dgram.createSocket({ type: 'udp4', reuseAddr: true });\ns.bind(5353);\n",
        'bind()': "const dgram = require('dgram');\ndgram.createSocket('udp4').bind();\n",
        'bind(0)': "const dgram = require('dgram');\ndgram.createSocket('udp4').bind(0);\n",
        'Function.bind':
            "const dgram = require('dgram');\nthis.on('ready', this.onReady.bind(this));\nfn.bind(null, 1);\n",
        'bind without dgram': 'server.bind(8080);\n',
        'serial list only': "const { SerialPort } = require('serialport');\nconst ports = await SerialPort.list();\n",
        'other module': "const n = require('noble-utils');\nconst u = require('usb-detection-helper');\n",
        'module in a text': "this.log.info(\"install 'noble' first\");\n// require('onoff')\n",
    };
    for (const [name, main] of Object.entries(cases)) {
        assert.deepStrictEqual(check(PW5114, adapter({ 'main.js': main })), [], name);
    }
    // the admin UI is browser code
    const admin = adapter({ 'src-admin/src/App.tsx': `${SERVER}server.listen(3000);\n` });
    assert.deepStrictEqual(check(PW5114, admin), []);
});

test('PW5114 reports registerUsedResource without the flag, but not an own wrapper', () => {
    const main = "await this.registerUsedResource('tcpPort', { port: 8095 });\n";
    const findings = check(PW5114, adapter({ 'main.js': main }));
    assert.deepStrictEqual(where(findings), ['main.js:1']);
    assert.match(findings[0].message, /refuses the registration/);
    for (const form of ['this.adapter?.registerUsedResource?.(t, d);', 'api.registerUsedResource!(t, d);']) {
        assert.strictEqual(check(PW5114, adapter({ 'main.js': `${form}\n` })).length, 1, form);
    }
    const wrapper = "registerUsedResource(this, 'tcpPort', { port });\n// this.registerUsedResource(x)\n";
    assert.deepStrictEqual(check(PW5114, adapter({ 'main.js': wrapper })), []);
    const off = adapter({ 'io-package.json': ioPackage({ declareUsedResources: false }), 'main.js': main });
    assert.strictEqual(check(PW5114, off).length, 1);
});

test('PW5114 reports the flag without any registration', () => {
    const io = ioPackage({ declareUsedResources: true });
    const findings = check(PW5114, adapter({ 'io-package.json': io, 'main.js': 'start();\n' }));
    assert.strictEqual(findings.length, 1);
    assert.strictEqual(findings[0].file, 'io-package.json');
    assert.ok(findings[0].line > 1);
    assert.match(findings[0].message, /never calls registerUsedResource/);
    // registration through Reflect.get, an own wrapper in another file, or a library that registers
    const reflect = "const register = Reflect.get(this, 'registerUsedResource');\n";
    assert.deepStrictEqual(check(PW5114, adapter({ 'io-package.json': io, 'main.js': reflect })), []);
    const files = adapter({ 'io-package.json': io, 'main.js': 'start();\n' });
    files['package.json'] = { ...files['package.json'], dependencies: { '@iobroker/webserver': '^1.0.0' } };
    assert.deepStrictEqual(check(PW5114, files), []);
    // a mention in a comment does not register anything
    const comment = adapter({ 'io-package.json': io, 'main.js': '// TODO registerUsedResource\n' });
    assert.strictEqual(check(PW5114, comment).length, 1);
});

test('PW5114 reports unguarded calls before js-controller 8', () => {
    const io = ioPackage({ declareUsedResources: true, dependencies: [{ 'js-controller': '>=6.0.11' }] });
    const main = [
        "await this.registerUsedResource('serialPort', { port });",
        'try {',
        "    await this.registerUsedResource('tcpPort', { port: 1 });",
        '} catch {',
        '    // older js-controller',
        '}',
        'if (ok) { await this.registerUsedResource(t, d); }',
        '',
    ].join('\n');
    const findings = check(PW5114, adapter({ 'io-package.json': io, 'main.js': main }));
    assert.deepStrictEqual(where(findings), ['main.js:1', 'main.js:7']);
    assert.match(findings[0].message, /without a guard/);
    const guards = [
        "if (this.supportsFeature('CONTROLLER_USED_RESOURCES')) {\n    await this.registerUsedResource(t, d);\n}\n",
        "if (typeof this.registerUsedResource === 'function') await this.registerUsedResource(t, d);\n",
    ];
    for (const g of guards) {
        assert.deepStrictEqual(check(PW5114, adapter({ 'io-package.json': io, 'main.js': g })), [], g);
    }
    for (const deps of [
        { dependencies: [{ 'js-controller': '>=8.0.0' }] },
        { globalDependencies: [{ 'js-controller': '^8.1.0' }] },
    ]) {
        const v8 = ioPackage({ declareUsedResources: true, ...deps });
        assert.deepStrictEqual(
            check(PW5114, adapter({ 'io-package.json': v8, 'main.js': main })),
            [],
            JSON.stringify(deps),
        );
    }
});

test('PW5114 copes with missing or odd io-package.json values', () => {
    const odd = [
        { common: { name: 'demo', declareUsedResources: 'yes', dependencies: 'js-controller' }, native: null },
        {
            common: { name: 'demo', declareUsedResources: true, dependencies: [null, 5, { 'js-controller': 8 }] },
            native: [],
        },
    ];
    for (const io of odd) {
        check(PW5114, adapter({ 'io-package.json': io, 'main.js': "this.registerUsedResource('x', {});\n" }));
    }
    const { 'io-package.json': _omit, ...files } = adapter({ 'main.js': `${SERVER}server.listen(80);\n` });
    assert.strictEqual(check(PW5114, files).length, 1);
    assert.strictEqual(check(PW5114, adapter({ 'io-package.json': '{ "common": ', 'main.js': 'x' })).length, 0);
});
