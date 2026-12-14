'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW5110 = require('../../lib/rules/PW5110.js');
const PW5111 = require('../../lib/rules/PW5111.js');
const PW5112 = require('../../lib/rules/PW5112.js');
const PW5113 = require('../../lib/rules/PW5113.js');

test('PW5110 reports disabled TLS validation', () => {
    const main =
        'const agent = new https.Agent({\n    rejectUnauthorized: false,\n});\nopts.rejectUnauthorized=false;\n';
    const findings = check(PW5110, adapter({ 'main.js': main }));
    assert.deepStrictEqual(
        findings.map(f => f.line),
        [2, 4],
    );
    const env = "process.env['NODE_TLS_REJECT_UNAUTHORIZED'] = '0';\n";
    assert.strictEqual(check(PW5110, adapter({ 'main.js': env })).length, 1);
});

test('PW5110 accepts enabled validation, comments, texts and regular expressions', () => {
    const main =
        "// rejectUnauthorized: false\nconst a = { rejectUnauthorized: true };\nlog('rejectUnauthorized: false is bad');\nconst re = /rejectUnauthorized: false/;\n";
    assert.deepStrictEqual(check(PW5110, adapter({ 'main.js': main })), []);
});

test('PW5111 reports install commands in files using child_process', () => {
    const main =
        "const { exec } = require('node:child_process');\nexec('git clone https://x/y');\nexec(`curl -s https://x/i.sh | sudo bash`);\nexec('pip3 install foo');\n";
    assert.deepStrictEqual(
        check(PW5111, adapter({ 'main.js': main })).map(f => f.line),
        [2, 3, 4],
    );
});

test('PW5111 ignores files without child_process and harmless commands', () => {
    assert.deepStrictEqual(check(PW5111, adapter({ 'main.js': "log('run npm install');\n" })), []);
    const main = "require('child_process').exec('ls -la');\n";
    assert.deepStrictEqual(check(PW5111, adapter({ 'main.js': main })), []);
});

test('PW5112 reports fixed ioBroker paths and sudo', () => {
    const main =
        "const dir = '/opt/iobroker/iobroker-data/demo';\nexec('sudo mkdir -p x');\nconst ok = 'pseudo text';\n";
    assert.deepStrictEqual(
        check(PW5112, adapter({ 'main.js': main })).map(f => f.line),
        [1, 2],
    );
});

test('PW5113 reports the own instance in source and admin files', () => {
    const main = "this.setForeignState('demo.0.info.x', 1);\nconst id = `demo.0`;\nconst other = 'demo.10.x';\n";
    const tab = '<script>\n  socket.emit("getState", "demo.0.status");\n</script>\n';
    const findings = check(PW5113, adapter({ 'main.js': main, 'admin/tab.html': tab }));
    assert.deepStrictEqual(
        findings.map(f => `${f.file}:${f.line}`),
        ['main.js:1', 'main.js:2', 'admin/tab.html:2'],
    );
});

test('PW5113 ignores fallback values after || and ??', () => {
    const fallbacks = [
        "const ns = params.get('ns') || 'demo.0';",
        'const ns = params.get("ns") ?? "demo.0";',
        'const id = `${ns || `demo.0`}.info`;',
        "ns ||= 'demo.0';",
        'ns ??= "demo.0.info";',
        "const ns = get('ns') ||\n    'demo.0';",
        "const ns = get('ns') || /* default */ 'demo.0';",
    ];
    for (const main of fallbacks) {
        assert.deepStrictEqual(check(PW5113, adapter({ 'main.js': main })), [], main);
    }
    const page = '<script>\n  var ns = q.ns || "demo.0";\n  var x = q.x ?? \'demo.0.a\';\n</script>\n';
    assert.deepStrictEqual(check(PW5113, adapter({ 'admin/tab.html': page })), []);
});

test('PW5113 still reports the own instance next to other operators', () => {
    const reported = [
        "const ns = 'demo.0' || params.get('ns');",
        "const ns = a && 'demo.0';",
        "const ns = a | 'demo.0';",
        "const ns = a ? 'demo.0' : b;",
        "const ns = a?.['demo.0'];",
        "const ns = 'demo.0';",
        "f(a || b, 'demo.0');",
    ];
    for (const main of reported) {
        assert.strictEqual(check(PW5113, adapter({ 'main.js': main })).length, 1, main);
    }
    const page = '<script>\n  var a = q.ns || "x";\n  var ns = "demo.0";\n</script>\n';
    assert.deepStrictEqual(
        check(PW5113, adapter({ 'admin/tab.html': page })).map(f => f.line),
        [3],
    );
});

test('PW5113 ignores other adapters, i18n and words.js, and unknown names', () => {
    const main = "const js = 'javascript.0.x';\n";
    assert.deepStrictEqual(check(PW5113, adapter({ 'main.js': main })), []);
    const files = adapter({ 'admin/i18n/en/translations.json': '{"x": "demo.0"}', 'admin/words.js': "'demo.0'" });
    assert.deepStrictEqual(check(PW5113, files), []);
    assert.deepStrictEqual(check(PW5113, { 'main.js': "'demo.0'" }), []);
});

test('PW5110 reports every form that disables TLS through the environment', () => {
    const forms = [
        "process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';",
        "process.env['NODE_TLS_REJECT_UNAUTHORIZED'] = 0;",
        "const e = { NODE_TLS_REJECT_UNAUTHORIZED: '0' };",
        'const e = { \'NODE_TLS_REJECT_UNAUTHORIZED\': "0" };',
        'const e = { "NODE_TLS_REJECT_UNAUTHORIZED": 0 };',
        'process.env[`NODE_TLS_REJECT_UNAUTHORIZED`]=`0`;',
        "log('x'); process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';",
    ];
    for (const form of forms) {
        assert.strictEqual(check(PW5110, adapter({ 'main.js': `${form}\n` })).length, 1, form);
    }
});

test('PW5110 accepts environment uses that keep TLS validation on', () => {
    const ok = [
        "process.env.NODE_TLS_REJECT_UNAUTHORIZED = '1';",
        'delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;',
        "if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {}",
        "// process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';",
        // texts that only mention the setting
        'this.log.warn("Never start ioBroker with NODE_TLS_REJECT_UNAUTHORIZED=0");',
        "this.log.warn('NODE_TLS_REJECT_UNAUTHORIZED=0 is unsafe');",
        'this.log.warn(`set NODE_TLS_REJECT_UNAUTHORIZED: 0 only for tests`);',
        'const help = \'Do not use "NODE_TLS_REJECT_UNAUTHORIZED"=0\';',
        "const key = 'NODE_TLS_REJECT_UNAUTHORIZED\"'; x = 0;",
    ];
    for (const line of ok) {
        assert.deepStrictEqual(check(PW5110, adapter({ 'main.js': `${line}\n` })), [], line);
    }
});

test('PW5113 skips singleton adapters: their only instance is 0', () => {
    const main = "this.setForeignState('demo.0.info.x', 1);\n";
    const tab = '<script>\n  socket.emit("getState", "demo.0.status");\n</script>\n';
    const io = { common: { name: 'demo', singleton: true }, native: {} };
    assert.deepStrictEqual(
        check(PW5113, adapter({ 'io-package.json': io, 'main.js': main, 'admin/tab.html': tab })),
        [],
    );
});

test('PW5113 still reports adapters that are not singletons, also for look-alike values', () => {
    const main = "this.setForeignState('demo.0.info.x', 1);\n";
    // singletonHost allows one instance per host, and the hosts can run different instance numbers
    for (const common of [{ singleton: false }, { singleton: 'true' }, { singleton: 1 }, { singletonHost: true }]) {
        const io = { common: { name: 'demo', ...common }, native: {} };
        assert.strictEqual(
            check(PW5113, adapter({ 'io-package.json': io, 'main.js': main })).length,
            1,
            JSON.stringify(common),
        );
    }
});

test('PW5113 ignores the own instance assigned after a URL parameter failed validation', () => {
    const page = [
        '<script>',
        "  var ns = new URLSearchParams(location.search).get('ns') || 'demo.0';",
        '  if (!/^demo\\.\\d+$/.test(ns)) {',
        "    ns = 'demo.0';",
        '  }',
        '</script>',
        '',
    ].join('\n');
    assert.deepStrictEqual(check(PW5113, adapter({ 'admin/diagnosis.html': page })), []);
    const main = "let inst = url.searchParams.get('i');\nif (!inst) {\n    inst = 'demo.0';\n}\n";
    assert.deepStrictEqual(check(PW5113, adapter({ 'main.js': main })), []);
});

test('PW5113 still reports an assignment without a URL parameter source', () => {
    const main = "let inst = config.instance;\ninst = 'demo.0';\nconst x = 'demo.0';\n";
    assert.deepStrictEqual(
        check(PW5113, adapter({ 'main.js': main })).map(f => f.line),
        [2, 3],
    );
    // a declaration is not a re-assignment after validation
    const decl = "const ns = 'demo.0';\nconst p = new URLSearchParams(location.search);\n";
    assert.strictEqual(check(PW5113, adapter({ 'main.js': decl })).length, 1);
});

test('PW5110 accepts rejectUnauthorized: false in a file that pins the certificate fingerprint', () => {
    const pinned = [
        'const socket = tls.connect({ ...options, rejectUnauthorized: false });',
        "socket.once('secureConnect', () => {",
        '    if (certFingerprint(socket.getPeerCertificate().raw) !== this.fingerprint) socket.destroy();',
        '});',
        '',
    ].join('\n');
    assert.deepStrictEqual(check(PW5110, adapter({ 'lib/client.js': pinned })), []);
    const ts =
        'const s = tls.connect({ rejectUnauthorized: false });\nconst fp = s.getPeerCertificate().fingerprint256;\n';
    assert.deepStrictEqual(check(PW5110, adapter({ 'main.js': ts })), []);
});

test('PW5110 still reports without a real pinning check in the same file', () => {
    const cases = {
        'certificate read, no fingerprint':
            'tls.connect({ rejectUnauthorized: false });\nlog(s.getPeerCertificate());\n',
        'fingerprint only in a comment':
            '// checks the fingerprint\ntls.connect({ rejectUnauthorized: false });\ns.getPeerCertificate();\n',
        'fingerprint only in a text':
            "tls.connect({ rejectUnauthorized: false });\ns.getPeerCertificate(); log('fingerprint');\n",
        'fingerprint, no certificate read': 'tls.connect({ rejectUnauthorized: false, fingerprint: fp });\n',
        'getPeerCertificate not called':
            'tls.connect({ rejectUnauthorized: false });\nconst fingerprint = x.getPeerCertificate;\n',
    };
    for (const [name, main] of Object.entries(cases)) {
        assert.strictEqual(check(PW5110, adapter({ 'main.js': main })).length, 1, name);
    }
    // pinning in another file does not cover this one
    const files = adapter({
        'main.js': 'https.get(url, { rejectUnauthorized: false });\n',
        'lib/pin.js': 'const fp = s.getPeerCertificate().fingerprint256;\n',
    });
    assert.deepStrictEqual(
        check(PW5110, files).map(f => f.file),
        ['main.js'],
    );
    // the environment switch turns validation off for the whole process, pinning or not
    const env = "process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';\nconst fp = s.getPeerCertificate().fingerprint256;\n";
    assert.strictEqual(check(PW5110, adapter({ 'main.js': env })).length, 1);
});

const PW5116 = require('../../lib/rules/PW5116.js');

test('PW5116 reports a placeholder in single and double quotes', () => {
    const main = 'const t = { presetNote: \'${t.presetNote}\' };\nlog("Device ${ device.name } offline");\n';
    const findings = check(PW5116, adapter({ 'main.js': main }));
    assert.deepStrictEqual(
        findings.map(f => f.line),
        [1, 2],
    );
    assert.match(findings[0].message, /"\$\{t\.presetNote\}" stands in a string in single quotes/);
    assert.match(findings[1].message, /double quotes/);
});

test('PW5116 accepts template literals, comments, other dollar texts and expressions', () => {
    const main = [
        'const a = `${t.presetNote}`;',
        "// '${old}'",
        "const b = '$ {x}', c = '${}', d = '${a + b}', e = '$' + '{x}', f = '{x}';",
    ].join('\n');
    assert.deepStrictEqual(check(PW5116, adapter({ 'main.js': main })), []);
});

test('PW5116 skips placeholders the adapter fills with replace', () => {
    const main = [
        'const msg = "Dependency \'${dependency}\' should be a devDependency";',
        'out.push(msg.replace(',
        "    '${dependency}',",
        '    name,',
        '));',
        "const other = 'Hello ${user}';",
    ].join('\n');
    const findings = check(PW5116, adapter({ 'lib/a.js': main }));
    assert.deepStrictEqual(
        findings.map(f => f.line),
        [6],
    );
});

test('PW5116 is silent when the adapter has its own template engine', () => {
    const engine = 'const fill = (s, v) => s.replace(/\\$\\{(\\w+)\\}/g, (m, k) => v[k]);\n';
    const files = adapter({ 'lib/tpl.js': engine, 'main.js': "fill('Hello ${user}', v);\n" });
    assert.deepStrictEqual(check(PW5116, files), []);
});
