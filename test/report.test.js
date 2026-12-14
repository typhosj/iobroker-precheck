'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { toText, toJson, toMarkdown, toAnnotations, withoutCommands } = require('../lib/report.js');

const result = (extra = {}) => ({
    version: '0.1.0',
    target: { url: 'https://github.com/me/ioBroker.demo', branch: 'main' },
    gitState: { uncommitted: false, unpushed: 0 },
    official: {
        version: '5.24.4',
        failed: null,
        log: ['[INFO] x'],
        findings: [{ code: 'E6013', severity: 'error', message: 'README bad' }],
    },
    findings: [
        { code: 'PW9001', severity: 'warning', message: 'a|b\nc', file: 'x.bak' },
        { code: 'PS1003', severity: 'suggestion', message: 'two icons', file: 'admin/demo.svg', line: 2 },
    ],
    ...extra,
});

test('text lists both parts and the counts', () => {
    const text = toText(result());
    assert.match(text, /Official RepoChecker 5\.24\.4 \(https:\/\/github\.com\/me\/ioBroker\.demo, branch main\)/);
    assert.match(text, /\[E6013\] README bad/);
    assert.match(text, /\[PW9001\] x\.bak: a\|b/);
    assert.match(text, /\[PS1003\] admin\/demo\.svg:2: two icons/);
    assert.match(text, /1 errors, 1 warnings, 1 suggestions/);
    assert.doesNotMatch(text, /Note:/);
});

test('text shows a failed official run and the git note', () => {
    const text = toText(
        result({
            gitState: { uncommitted: true, unpushed: null },
            official: { version: null, failed: 'offline', log: [], findings: [] },
        }),
    );
    assert.match(text, /official checker failed: offline/);
    assert.match(text, /Note: the official checker reads the repository on GitHub/);
});

test('a checked branch without upstream gets its own note', () => {
    const noUpstream = { uncommitted: false, unpushed: null, branch: 'main' };
    const note = /Note: the local branch main has no upstream branch/;
    assert.match(toText(result({ gitState: noUpstream })), note);
    assert.match(toMarkdown(result({ gitState: { ...noUpstream, uncommitted: true } })), note);
    // another branch is checked (--branch, --repo), or detached, or with upstream: no such note
    assert.doesNotMatch(toText(result({ gitState: { ...noUpstream, branch: 'dev' } })), /Note:/);
    assert.doesNotMatch(toText(result({ gitState: { ...noUpstream, branch: null } })), /Note:/);
    assert.doesNotMatch(toText(result({ gitState: { ...noUpstream, unpushed: 0 } })), /Note:/);
    assert.doesNotMatch(toText(result({ gitState: noUpstream, target: { url: 'u', branch: null } })), /Note:/);
    assert.doesNotMatch(toText(result({ gitState: noUpstream, official: null })), /Note:/);
});

test('text without official part and without findings', () => {
    const text = toText(result({ official: null, target: null, gitState: null, findings: [] }));
    assert.doesNotMatch(text, /Official RepoChecker/);
    assert.match(text, /no findings/);
});

test('json has no captured log', () => {
    const json = JSON.parse(toJson(result()));
    assert.strictEqual(json.official.log, undefined);
    assert.strictEqual(json.findings.length, 2);
});

test('markdown escapes table cells and carries the disclaimer', () => {
    const md = toMarkdown(result());
    assert.match(md, /\| PW9001 \| precheck \| x\.bak \| a\\\|b c \|/);
    assert.match(md, /\| E6013 \| RepoChecker \| {2}\| README bad \|/);
    assert.match(md, /not an official ioBroker tool/);
});

test('markdown shows HTML from the repository as text', () => {
    const md = toMarkdown(
        result({
            target: { url: 'u', branch: 'a<b' },
            gitState: { uncommitted: false, unpushed: null, branch: 'a<b' },
            official: { version: null, failed: 'bad <b>tag</b>', log: [], findings: [] },
            findings: [
                {
                    code: 'PW5112',
                    severity: 'warning',
                    message: "'/opt/iobroker/<!--' &amp; <img src=x>",
                    file: 'a<.js',
                },
            ],
        }),
    );
    assert.doesNotMatch(md, /<!--|<img|<b>|a<b|a<\.js/);
    assert.match(md, /&lt;!--' &amp;amp; &lt;img src=x&gt;/);
    assert.match(md, /> Official checker failed: bad &lt;b&gt;tag&lt;\/b&gt;/);
    assert.match(md, /the local branch a&lt;b has no upstream/);
    assert.match(md, /\| a&lt;\.js \|/);
    // the disclaimer is still the last line
    assert.match(md, /not an official ioBroker tool[^\n]*\n$/);
});

test('annotations only for rule findings with a file, with path prefix and escaping', () => {
    const out = toAnnotations(result(), 'sub/dir');
    assert.strictEqual(
        out,
        '::notice file=sub/dir/admin/demo.svg,line=2,title=PS1003::two icons\n' +
            '::warning file=sub/dir/x.bak,title=PW9001::a|b%0Ac\n',
    );
    assert.strictEqual(toAnnotations(result({ findings: [] }), ''), '');
});

test('withoutCommands switches workflow commands off around a text', () => {
    assert.strictEqual(withoutCommands('a\n::error::x', 'tok'), '::stop-commands::tok\na\n::error::x\n::tok::\n');
    assert.strictEqual(withoutCommands('a\n', 'tok'), '::stop-commands::tok\na\n::tok::\n');
});
