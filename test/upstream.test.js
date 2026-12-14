'use strict';
// Guards code and lists copied from @iobroker/repochecker. When a test here fails, RepoChecker
// changed the original: copy it again and update the expected value in this file.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { LANGUAGES } = require('../lib/helpers.js');
const { loadRules } = require('../lib/run.js');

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

test('PW0002 finds getMinimumNodeJsVersion and the required Node.js version of RepoChecker', () => {
    const { getMinimumNodeJsVersion } = require('@iobroker/repochecker/lib/common.js');
    assert.strictEqual(typeof getMinimumNodeJsVersion, 'function', 'lib/common.js no longer exports it');
    assert.strictEqual(getMinimumNodeJsVersion('>=20'), '20.0.0');
    assert.match(
        read('lib/M0000_PackageJson.js'),
        /let requiredNodeVersion = '22';/,
        'requiredNodeVersion changed: update REQUIRED_MAJOR in lib/rules/PW0002.js',
    );
    assert.match(
        read('lib/config.js'),
        /context\.cfg\.onlyWWW = !!context\.ioPackageJson\.common\?\.onlyWWW;/,
        'RepoChecker reads onlyWWW differently: check the condition in lib/rules/PW0002.js',
    );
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

test('copied role lookup is unchanged in RepoChecker lib/objectStructure.js', () => {
    const text = read('lib/objectStructure.js');
    assert.strictEqual(
        sha(region(text, 'function createRoleRuleMaps(', '    return null;')),
        '126e45cc41a820d1521d81d2574e714aa13c69b30ee0d6adbd503ed39f4d5266',
        'createRoleRuleMaps or getRoleRule changed: copy them again into lib/roles.js',
    );
    assert.strictEqual(typeof require('@iobroker/repochecker/lib/config_StateRoles.js').STATE_ROLE_RULES, 'object');
});

// Every issue code of the installed RepoChecker, so that a new official check is noticed and
// compared with the rules here. Update after review with:
//   UPDATE_UPSTREAM_CODES=1 node --test test/upstream.test.js
const CODES_FILE = path.join(__dirname, 'upstream-codes.json');
const CODE = /[[`'"]([EWS]\d{4})[\]`'"]/g;

/**
 * @param {string[]} files source files of the RepoChecker, relative to its folder
 * @returns {Map<string, string>} code -> first source line that uses it
 */
function upstreamCodes(files) {
    const codes = new Map();
    for (const file of files) {
        for (const line of read(file).split('\n')) {
            for (const m of line.matchAll(CODE)) {
                if (!codes.has(m[1])) {
                    codes.set(m[1], `${file}: ${line.trim()}`);
                }
            }
        }
    }
    return codes;
}

/**
 * @param {string[]} known codes of the snapshot
 * @param {Map<string, string>} current code -> source line
 * @param {{code: string, supersededBy: string[]}[]} rules
 * @returns {string[]} one line per difference, empty when the snapshot is current
 */
function codeChanges(known, current, rules) {
    const knownSet = new Set(known);
    const added = [...current.keys()].filter(c => !knownSet.has(c)).sort();
    const removed = known.filter(c => !current.has(c));
    const unknown = rules.flatMap(r => r.supersededBy.filter(c => !current.has(c)).map(c => `${r.code} -> ${c}`));
    return [
        ...added.map(c => `new ${c}  ${current.get(c)}`),
        ...removed.map(c => `removed ${c}`),
        ...unknown.map(u => `supersededBy names a code the RepoChecker does not have: ${u}`),
    ];
}

test('codeChanges lists new and removed codes and supersededBy entries the RepoChecker lacks', () => {
    const current = new Map([
        ['E0001', 'a.js: x'],
        ['W5999', 'b.js: [W5999] new check'],
    ]);
    assert.deepStrictEqual(codeChanges(['E0001'], new Map([['E0001', 'a.js: x']]), []), []);
    assert.deepStrictEqual(codeChanges([], new Map(), []), []);
    assert.deepStrictEqual(codeChanges(['E0001'], current, []), ['new W5999  b.js: [W5999] new check']);
    assert.deepStrictEqual(
        codeChanges(['E0001', 'S1234', 'E5555'], new Map([['E0001', 'a.js: x']]), [
            { code: 'PW5101', supersededBy: ['S1234'] },
            { code: 'PW5110', supersededBy: [] },
        ]),
        ['removed S1234', 'removed E5555', 'supersededBy names a code the RepoChecker does not have: PW5101 -> S1234'],
    );
    // a typo in supersededBy, with an unchanged snapshot
    assert.deepStrictEqual(
        codeChanges(['E0001'], new Map([['E0001', 'a.js: x']]), [{ code: 'PW9001', supersededBy: ['E001'] }]),
        ['supersededBy names a code the RepoChecker does not have: PW9001 -> E001'],
    );
});

test('upstreamCodes finds bracketed, template and quoted codes, but not longer numbers', () => {
    const lines = [
        "context.errors.push('[E1001] text');",
        'context.warnings.push(`[W1118] text ${x}`);',
        "const issueCode = level === 'W' ? 'W0083' : 'S0082';",
        "'[E12345] too long' 'E123' [X1234] [e1234]",
    ];
    const found = lines.flatMap(l => [...l.matchAll(CODE)].map(m => m[1]));
    assert.deepStrictEqual(found, ['E1001', 'W1118', 'W0083', 'S0082']);
});

test('every RepoChecker issue code is known; new ones are checked against the rules here', () => {
    const files = ['index.js', ...fs.readdirSync(path.join(upstreamDir, 'lib')).map(f => `lib/${f}`)].filter(f =>
        f.endsWith('.js'),
    );
    const current = upstreamCodes(files);
    assert.ok(current.size > 100, `only ${current.size} codes found: did the RepoChecker source move?`);
    if (process.env.UPDATE_UPSTREAM_CODES) {
        fs.writeFileSync(CODES_FILE, `${JSON.stringify([...current.keys()].sort(), null, 4)}\n`);
    }
    const known = JSON.parse(fs.readFileSync(CODES_FILE, 'utf8'));
    const changes = codeChanges(known, current, loadRules());
    const version = require('@iobroker/repochecker/package.json').version;
    assert.deepStrictEqual(
        changes,
        [],
        `RepoChecker ${version} changed its issue codes.
For each new code: if a rule here reports the same problem, add the code to its supersededBy.
For each removed code: take it out of supersededBy. Then update the list with
  UPDATE_UPSTREAM_CODES=1 node --test test/upstream.test.js
${changes.join('\n')}`,
    );
});

test('German word list equals GERMAN_WORDS of RepoChecker lib/M6000_Readme.js', () => {
    const { UPSTREAM_WORDS } = require('../lib/german.js');
    const m = /const GERMAN_WORDS = \[([\s\S]*?)\];/.exec(read('lib/M6000_Readme.js'));
    assert.ok(m, 'GERMAN_WORDS not found in lib/M6000_Readme.js');
    const upstream = [...m[1].matchAll(/'([^']*)'/g)].map(x => x[1]);
    assert.deepStrictEqual(UPSTREAM_WORDS, upstream);
});
