'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { tokenize, lineAt } = require('../lib/source.js');

test('finds quoted strings and removes comments', () => {
    const text = "const a = 'x // y'; // comment 'no'\nconst b = \"two\";";
    const r = tokenize(text);
    assert.deepStrictEqual(
        r.strings.map(s => [s.value, s.line]),
        [
            ['x // y', 1],
            ['two', 2],
        ],
    );
    assert.ok(!r.code.includes('comment'));
    assert.strictEqual(r.code.length, text.length);
    assert.strictEqual(r.bare.length, text.length);
});

test('handles block comments and nested template literals', () => {
    const r = tokenize("/* 'a'\n*/ x = `id.${n + '}'}.${o ? `in` : 'b'}end`; y = 1;");
    assert.deepStrictEqual(
        r.strings.map(s => [s.value, s.line]),
        [
            ['}', 2],
            ['in', 2],
            ['b', 2],
            ['id.${}.${}end', 2],
        ],
    );
});

test('skips regular expression literals but not divisions', () => {
    const r = tokenize("const re = /'[\"/]'/g; const s = 'ok'; const d = a / b / 'c';");
    assert.deepStrictEqual(
        r.strings.map(s => s.value),
        ['ok', 'c'],
    );
    assert.deepStrictEqual(
        tokenize("return /x'/.test(s) && 'k'").strings.map(s => s.value),
        ['k'],
    );
    assert.ok(!tokenize('const re = /write: true/g;').bare.includes('write'));
});

test('bare hides string contents, so identifiers in strings do not count', () => {
    const text = "this.subscribeStates('*'); const s = 'subscribeStates(';";
    const r = tokenize(text);
    assert.strictEqual((r.bare.match(/subscribeStates\s*\(/g) || []).length, 1);
    assert.strictEqual(r.bare.length, text.length);
});

test('handles escapes and multi-line templates', () => {
    const r = tokenize("x = 'it\\'s'; y = `a\nb`; z = 'q'");
    assert.deepStrictEqual(
        r.strings.map(s => [s.value, s.line]),
        [
            ["it's", 1],
            ['a\nb', 1],
            ['q', 2],
        ],
    );
});

test('unterminated strings and empty input do not throw', () => {
    assert.deepStrictEqual(tokenize('').strings, []);
    assert.deepStrictEqual(
        tokenize("x = 'open\ny = 1").strings.map(s => s.value),
        ['open'],
    );
    assert.deepStrictEqual(
        tokenize('x = `open ${a').strings.map(s => s.value),
        [],
    );
});

test('a "/" that is not a regular expression keeps the line count', () => {
    const lines = src => tokenize(src).strings.map(s => [s.value, s.line]);
    // JSX closing tags, TypeScript non-null division, division after ++
    assert.deepStrictEqual(lines("(\n  <div>\n    <p>x</p>\n  </div>\n);\nconst id = 'a.0.b';"), [['a.0.b', 6]]);
    assert.deepStrictEqual(lines("y = this.config.interval! / 1000;\nconst id = 'a.0.b';"), [['a.0.b', 2]]);
    assert.deepStrictEqual(lines("y = i++ / n;\nconst id = 'a.0.b';"), [['a.0.b', 2]]);
    // an escaped line break inside such a "/" ends it, too
    assert.deepStrictEqual(lines("y = (a) + /x\\\nconst id = 'a.0.b';"), [['a.0.b', 2]]);
    // a "/" on the last line without a line break
    assert.deepStrictEqual(lines("x = '1';\n</div>"), [['1', 1]]);
    // real regular expressions still end at their "/" and flags
    assert.deepStrictEqual(lines("r = /'a'\\//gi; s = 'b';\nt = 'c';"), [
        ['b', 1],
        ['c', 2],
    ]);
});

test('a backslash at the end of a line continues a string and counts the line', () => {
    const lines = src => tokenize(src).strings.map(s => [s.value, s.line]);
    assert.deepStrictEqual(lines("a = 'one\\\ntwo';\nb = 'x';"), [
        ['onetwo', 1],
        ['x', 3],
    ]);
    assert.deepStrictEqual(lines('a = "one\\\r\ntwo";\r\nb = \'x\';'), [
        ['onetwo', 1],
        ['x', 3],
    ]);
    assert.deepStrictEqual(lines("a = `one\\\ntwo`;\nb = 'x';"), [
        ['onetwo', 1],
        ['x', 3],
    ]);
    assert.deepStrictEqual(lines("a = `one\\\r\ntwo`;\nb = 'x';"), [
        ['onetwo', 1],
        ['x', 3],
    ]);
    // a backslash as the very last character does not throw
    assert.deepStrictEqual(lines("a = 'x\\"), [['x', 1]]);
    assert.deepStrictEqual(lines('a = `x\\'), []);
});

test('lineAt counts lines from 1', () => {
    assert.strictEqual(lineAt('a\nb\nc', 0), 1);
    assert.strictEqual(lineAt('a\nb\nc', 4), 3);
});

const { closingIndex, enclosingBrace, topLevel } = require('../lib/source.js');
const { lineOf } = require('../lib/helpers.js');

test('closingIndex finds the matching bracket and ignores brackets in strings', () => {
    const { bare } = tokenize("f(a, { b: [1, ')'] }, c) + x");
    assert.strictEqual(closingIndex(bare, 1), 23);
    assert.strictEqual(closingIndex(bare, 5), 19);
    assert.strictEqual(closingIndex(bare, 0), -1);
    assert.strictEqual(closingIndex(tokenize('f(a, {b)').bare, 1), -1);
});

test('enclosingBrace returns the object around an index, not a call', () => {
    const text = "x = { common: { role: 'state', type: f('y') } };";
    const { bare } = tokenize(text);
    assert.strictEqual(enclosingBrace(bare, text.indexOf("'state'")), text.indexOf('{ role'));
    assert.strictEqual(enclosingBrace(bare, text.indexOf("'y'")), -1);
    assert.strictEqual(enclosingBrace(bare, 0), -1);
});

test('topLevel blanks nested brackets', () => {
    const text = "{ role: 'x', name: { en: 'y' }, write: f(true) }";
    const { code, bare } = tokenize(text);
    const flat = topLevel(code, bare, 0, closingIndex(bare, 0));
    assert.match(flat, /role: 'x', name: \{\s+\}, write: f\(\s+\)/);
});

test('lineOf finds a needle after an offset', () => {
    assert.strictEqual(lineOf('a\nb\na', 'a'), 1);
    assert.strictEqual(lineOf('a\nb\na', 'a', 1), 3);
    assert.strictEqual(lineOf('a', 'z'), undefined);
});
