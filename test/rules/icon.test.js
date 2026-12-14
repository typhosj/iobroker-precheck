'use strict';
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { adapter, check, makeRepo } = require('../helpers.js');
const { iconFiles } = require('../../lib/helpers.js');
const PE1001 = require('../../lib/rules/PE1001.js');
const PE1002 = require('../../lib/rules/PE1002.js');
const PS1003 = require('../../lib/rules/PS1003.js');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]);
const SVG = '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>';

const withIcon = (icon, files) =>
    adapter({
        'io-package.json': { common: { name: 'demo', icon }, native: {} },
        ...files,
    });

test('iconFiles: icon and local extIcon, existing only', () => {
    const repo = makeRepo(
        adapter({
            'io-package.json': {
                common: {
                    name: 'demo',
                    icon: 'demo.png',
                    extIcon: 'https://raw.githubusercontent.com/someone/ioBroker.demo/main/admin/big.png',
                },
            },
            'admin/demo.png': PNG,
            'admin/big.png': PNG,
        }),
    );
    assert.deepStrictEqual(iconFiles(repo), ['admin/demo.png', 'admin/big.png']);
    assert.deepStrictEqual(iconFiles(makeRepo(adapter())), []);
    assert.deepStrictEqual(iconFiles(makeRepo({ 'io-package.json': '{' })), []);
});

test('PE1001 knows the template icon hashes', () => {
    assert.strictEqual(PE1001.TEMPLATE_ICON_HASHES.size, 2);
    for (const hash of PE1001.TEMPLATE_ICON_HASHES) {
        assert.match(hash, /^[0-9a-f]{64}$/);
    }
});

test('PE1001 reports a template icon and accepts an own one', () => {
    const own = Buffer.from('own icon');
    assert.deepStrictEqual(check(PE1001, withIcon('demo.png', { 'admin/demo.png': own })), []);
    const hash = crypto.createHash('sha256').update(own).digest('hex');
    PE1001.TEMPLATE_ICON_HASHES.add(hash);
    try {
        const findings = check(PE1001, withIcon('demo.png', { 'admin/demo.png': own }));
        assert.strictEqual(findings.length, 1);
        assert.strictEqual(findings[0].file, 'admin/demo.png');
        assert.match(findings[0].message, /template icon/);
    } finally {
        PE1001.TEMPLATE_ICON_HASHES.delete(hash);
    }
});

test('PE1002 accepts matching content', () => {
    assert.deepStrictEqual(check(PE1002, withIcon('demo.png', { 'admin/demo.png': PNG })), []);
    assert.deepStrictEqual(check(PE1002, withIcon('demo.jpg', { 'admin/demo.jpg': JPG })), []);
    assert.deepStrictEqual(check(PE1002, withIcon('demo.svg', { 'admin/demo.svg': SVG })), []);
});

test('PE1002 reports content that does not match the extension', () => {
    const svgAsPng = check(PE1002, withIcon('demo.png', { 'admin/demo.png': SVG }));
    assert.strictEqual(svgAsPng.length, 1);
    assert.match(svgAsPng[0].message, /extension \.png but contains SVG data/);
    const pngAsJpg = check(PE1002, withIcon('demo.jpg', { 'admin/demo.jpg': PNG }));
    assert.match(pngAsJpg[0].message, /contains PNG data/);
    const garbage = check(PE1002, withIcon('demo.svg', { 'admin/demo.svg': 'hello' }));
    assert.match(garbage[0].message, /not a valid SVG file/);
});

test('PE1002 ignores other extensions and missing files', () => {
    assert.deepStrictEqual(check(PE1002, withIcon('demo.gif', { 'admin/demo.gif': 'x' })), []);
    assert.deepStrictEqual(check(PE1002, withIcon('demo.png', {})), []);
});

test('PS1003 reports an unused second icon format', () => {
    const findings = check(PS1003, withIcon('demo.svg', { 'admin/demo.svg': SVG, 'admin/demo.png': PNG }));
    assert.strictEqual(findings.length, 1);
    assert.strictEqual(findings[0].file, 'admin/demo.png');
    assert.deepStrictEqual(check(PS1003, withIcon('demo.svg', { 'admin/demo.svg': SVG })), []);
    assert.deepStrictEqual(check(PS1003, withIcon('other.svg', { 'admin/demo.svg': SVG, 'admin/demo.png': PNG })), []);
});

test('PS1003 keeps a second icon that another file refers to', () => {
    const both = { 'admin/demo.svg': SVG, 'admin/demo.png': PNG };
    const refs = [
        ['README.md', '![Logo](admin/demo.png)\n'],
        ['README.md', '<img src="https://raw.githubusercontent.com/x/ioBroker.demo/main/admin/demo.png">'],
        ['admin/index_m.html', '<img src="demo.png" class="logo">'],
        ['admin/jsonConfig.json', '{ "logo": { "type": "staticImage", "src": "demo.png" } }'],
        ['src-admin/App.tsx', "import logo from '../admin/demo.png';"],
    ];
    for (const [file, text] of refs) {
        assert.deepStrictEqual(check(PS1003, withIcon('demo.svg', { ...both, [file]: text })), [], file);
    }
    // names that only contain the file name, and files that are not text, do not count
    const others = [
        ['README.md', 'see admin/demo.png.bak and mydemo.png and demo.png-old'],
        ['admin/notes.txt', 'demo.png'],
        ['README.md', 'admin/DEMO.PNG'],
    ];
    for (const [file, text] of others) {
        assert.strictEqual(check(PS1003, withIcon('demo.svg', { ...both, [file]: text })).length, 1, text);
    }
});

test('PE1002 accepts an SVG with a long leading comment and a UTF-16 SVG', () => {
    const long = `<?xml version="1.0"?>\n<!-- ${'x'.repeat(5000)} -->\n<svg xmlns="http://www.w3.org/2000/svg"></svg>`;
    assert.deepStrictEqual(check(PE1002, withIcon('demo.svg', { 'admin/demo.svg': long })), []);
    const le = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(SVG, 'utf16le')]);
    assert.deepStrictEqual(check(PE1002, withIcon('demo.svg', { 'admin/demo.svg': le })), []);
    const be = Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(SVG, 'utf16le').swap16()]);
    assert.deepStrictEqual(check(PE1002, withIcon('demo.svg', { 'admin/demo.svg': be })), []);
    assert.strictEqual(check(PE1002, withIcon('demo.svg', { 'admin/demo.svg': 'hello' })).length, 1);
});
