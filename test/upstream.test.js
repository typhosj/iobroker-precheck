'use strict';
// Guards code and lists copied from @iobroker/repochecker. When a test here fails, RepoChecker
// changed the original: copy it again and update the expected value in this file.
// sha and region are used by the tests added in later tasks.
/* eslint-disable @typescript-eslint/no-unused-vars */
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
