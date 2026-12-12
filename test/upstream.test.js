'use strict';
// Guards code and lists copied from @iobroker/repochecker. When a test here fails, RepoChecker
// changed the original: copy it again and update the expected value in this file.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { LANGUAGES } = require('../lib/helpers.js');

const upstreamDir = path.dirname(require.resolve('@iobroker/repochecker/package.json'));
const read = rel => fs.readFileSync(path.join(upstreamDir, rel), 'utf8').replace(/\r\n/g, '\n');
const sha = text => crypto.createHash('sha256').update(text).digest('hex');

/** Text from the first start marker to the end of the line where the end marker begins. */
function region(text, start, end) {
    const s = text.indexOf(start);
    assert.ok(s >= 0, `start marker not found: ${start}`);
    const e = text.indexOf(end, s);
    assert.ok(e >= 0, `end marker not found: ${end}`);
    const eol = text.indexOf('\n', e);
    return text.slice(s, eol < 0 ? text.length : eol);
}

test('LANGUAGES equals allowedLanguages of RepoChecker lib/config.js', () => {
    const m = /const allowedLanguages = (\[[^\]]*\]);/.exec(read('lib/config.js'));
    assert.ok(m, 'allowedLanguages not found in lib/config.js');
    assert.deepStrictEqual(LANGUAGES, JSON.parse(m[1].replace(/'/g, '"')));
});

test('copied README install checks are unchanged in RepoChecker lib/M6000_Readme.js', () => {
    const text = read('lib/M6000_Readme.js');
    assert.strictEqual(
        sha(region(text, 'function stripMarkdownInlineFormatting(', '    return text;')),
        '49b23c6a1f20d8ccf6125912246a04b63028f8313e789713b715a6d88f2dd330',
        'stripMarkdownInlineFormatting changed: copy it again into lib/install-patterns.js',
    );
    assert.strictEqual(
        sha(region(text, 'const npmInstallRegex', "'[E6013] README.md suggests")),
        'e6b1e5b37d7b4d9890d3a83a324323092d29fb2a647a8204e3c36d3e373b2f7d',
        'the E6012/E6013 patterns changed: copy them again into lib/install-patterns.js',
    );
});
