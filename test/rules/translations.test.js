'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { adapter, check } = require('../helpers.js');
const PW5204 = require('../../lib/rules/PW5204.js');
const { LANGUAGES } = require('../../lib/helpers.js');

const ALL =
    "{ en: 'a', de: 'b', ru: 'c', pt: 'd', nl: 'e', fr: 'f', it: 'g', es: 'h', pl: 'i', uk: 'j', 'zh-cn': 'k' }";
const where = findings => findings.map(f => `${f.file}:${f.line}`).sort();
const FULL = Object.fromEntries(LANGUAGES.map(l => [l, `text ${l}`]));

test('PW5204 reports translated texts with en and some languages, one finding per file', () => {
    const main = [
        'const objects = {',
        "    today: { type: 'state', common: { name: { en: 'Today', de: 'Heute' } } },",
        "    week: { type: 'state', common: { name: { 'en': \"Week\", \"de\": `Woche ${n}`, fr: 'Semaine' } } },",
        '};',
        '',
    ].join('\n');
    const findings = check(PW5204, adapter({ 'main.js': main, 'lib/texts.js': "const t = { en: 'Only English' };\n" }));
    assert.deepStrictEqual(where(findings), ['lib/texts.js:1', 'main.js:2']);
    const byFile = Object.fromEntries(findings.map(f => [f.file, f.message]));
    assert.match(byFile['main.js'], /^2 translated texts here lack ru, pt, nl, fr, it, es, pl, uk, zh-cn\./);
    assert.match(byFile['main.js'], /E6001/);
    assert.match(byFile['lib/texts.js'], /^A translated text here lacks de, ru, /);
});

test('PW5204 accepts complete texts and objects that are not translated texts', () => {
    const main = [
        `const full = ${ALL};`,
        `const multiline = ${ALL.replace(/, /g, ',\n    ')};`,
        "const spread = { ...base, en: 'a', de: 'b' };",
        'type Text = { en: string; de: string };',
        'const tables = { en: enLang, de: deLang };',
        "const nested = { en: { a: 'x' }, de: { a: 'y' } };",
        "const unit = { en: 'a', de: 'b', unit: 'x' };",
        "const noEn = { de: 'a', fr: 'b' };",
        "const upper = { EN: 'a', DE: 'b' };",
        "const region = { en: 'a', 'zh-CN': 'b' };",
        "const joined = { en: 'a' + suffix, de: 'b' };",
        "const call = { en: t('a'), de: t('b') };",
        'const twoTemplates = { en: `a` + `b`, de: `c` };',
        "const shorthand = { en, de: 'b' };",
        "// const commented = { en: 'a', de: 'b' };",
        "const text = \"{ en: 'a', de: 'b' }\";",
        'const empty = {};',
        "if (x) { en: 'a'; }",
        '',
    ].join('\n');
    assert.deepStrictEqual(check(PW5204, adapter({ 'main.js': main })), []);
});

test('PW5204 copes with commas, braces and line breaks inside the texts', () => {
    const main = 'const t = {\n    en: \'Mon, Tue {day}\',\n    de: "Mo, Di }",\n};\n';
    const findings = check(PW5204, adapter({ 'main.js': main }));
    assert.deepStrictEqual(where(findings), ['main.js:1']);
    assert.match(findings[0].message, /^A translated text here lacks ru,/);
    // an unclosed object at the end of a file is no finding and no exception
    assert.deepStrictEqual(check(PW5204, adapter({ 'main.js': "const t = { en: 'a', de: 'b'\n" })), []);
});

test('PW5204 reports names and descriptions of instanceObjects at the first affected id', () => {
    const ioPackage = {
        common: { name: 'demo', titleLang: { en: 'Demo', de: 'Demo' } },
        native: {},
        instanceObjects: [
            { _id: 'info', type: 'channel', common: { name: 'Information' } },
            { _id: 'info.connection', type: 'state', common: { name: { en: 'Connected', de: 'Verbunden' } } },
            { _id: 'info.full', type: 'state', common: { name: FULL } },
            {
                _id: 'info.desc',
                type: 'state',
                common: { name: 'Text', desc: { en: 'A text', de: 'Ein Text', ru: 'x' } },
            },
        ],
    };
    const findings = check(PW5204, adapter({ 'io-package.json': ioPackage }));
    assert.strictEqual(findings.length, 1);
    assert.strictEqual(findings[0].file, 'io-package.json');
    const text = JSON.stringify(ioPackage, null, 4).split('\n');
    assert.strictEqual(text[findings[0].line - 1].includes('"info.connection"'), true);
    assert.match(findings[0].message, /^2 translated texts here lack ru, pt, /);
});

test('PW5204 skips strings, other keys and broken instanceObjects', () => {
    const cases = [
        { instanceObjects: [{ _id: 'a', common: { name: 'English only' } }] },
        { instanceObjects: [{ _id: 'b', common: { name: { en: 'x', de: 'y', unit: 'z' } } }] },
        { instanceObjects: [{ _id: 'c', common: { name: { de: 'nur Deutsch' } } }] },
        { instanceObjects: [{ _id: 'd', common: { name: ['en', 'de'] } }] },
        { instanceObjects: [null, 5, { _id: 'e' }, { _id: 'f', common: null }] },
        { instanceObjects: 'none' },
    ];
    for (const extra of cases) {
        const io = { common: { name: 'demo' }, native: {}, ...extra };
        assert.deepStrictEqual(check(PW5204, adapter({ 'io-package.json': io })), [], JSON.stringify(extra));
    }
    assert.deepStrictEqual(check(PW5204, adapter({ 'io-package.json': '{ "instanceObjects": [ }' })), []);
    // without an _id the finding points at instanceObjects
    const noId = { common: { name: 'demo' }, native: {}, instanceObjects: [{ common: { name: { en: 'x' } } }] };
    assert.strictEqual(check(PW5204, adapter({ 'io-package.json': noId })).length, 1);
});
