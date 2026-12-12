'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { makeRepo, writeFiles, adapter } = require('./helpers.js');
const { loadRepo } = require('../lib/repo.js');

const hasGit = (() => {
    try {
        execFileSync('git', ['--version'], { stdio: 'ignore' });
        return true;
    } catch {
        return false;
    }
})();

test('lists files sorted and skips node_modules', () => {
    const repo = makeRepo(adapter({ 'lib/b.js': 'x', 'lib/a.js': 'y', 'node_modules/x/index.js': 'z' }));
    assert.deepStrictEqual(repo.files, ['io-package.json', 'lib/a.js', 'lib/b.js', 'main.js', 'package.json']);
    assert.strictEqual(repo.read('lib/a.js'), 'y');
    assert.strictEqual(repo.read('missing.js'), null);
    assert.ok(repo.readBuffer('lib/b.js')?.equals(Buffer.from('x')));
    assert.strictEqual(repo.has('main.js'), true);
});

test('parses package.json and io-package.json and derives the adapter name', () => {
    const repo = makeRepo(adapter());
    assert.strictEqual(repo.packageJson.name, 'iobroker.demo');
    assert.strictEqual(repo.ioPackageJson.common.name, 'demo');
    assert.strictEqual(repo.adapterName, 'demo');
});

test('broken or missing JSON gives null, name falls back to io-package.json', () => {
    const repo = makeRepo(adapter({ 'package.json': '{ broken' }));
    assert.strictEqual(repo.packageJson, null);
    assert.strictEqual(repo.adapterName, 'demo');
    const empty = makeRepo({ 'README.md': '# x' });
    assert.strictEqual(empty.packageJson, null);
    assert.strictEqual(empty.ioPackageJson, null);
    assert.strictEqual(empty.adapterName, '');
    assert.deepStrictEqual(empty.sourceFiles, []);
});

test('JSON arrays are not accepted as package files', () => {
    assert.strictEqual(makeRepo({ 'package.json': '[1]' }).packageJson, null);
});

test('source files of a JavaScript adapter', () => {
    const repo = makeRepo(
        adapter({
            'lib/tools.js': '',
            'lib/test/helper.js': '',
            'lib/tools.test.js': '',
            'build/main.js': '',
            'admin/src/app.jsx': '',
            'admin/build/index.js': '',
            'other/script.js': '',
        }),
    );
    assert.deepStrictEqual(repo.sourceFiles, ['admin/src/app.jsx', 'lib/tools.js', 'main.js']);
});

test('source files of a TypeScript adapter', () => {
    const repo = makeRepo(
        adapter({
            'package.json': { name: 'iobroker.demo', main: 'build/main.js' },
            'src/main.ts': '',
            'src/lib/api.ts': '',
            'src/lib/types.d.ts': '',
            'build/main.js': '',
            'main.js': '',
            'src-admin/index.tsx': '',
        }),
    );
    assert.deepStrictEqual(repo.sourceFiles, ['src-admin/index.tsx', 'src/lib/api.ts', 'src/main.ts']);
});

test('scan tokenizes once and returns null for missing files', () => {
    const repo = makeRepo(adapter({ 'main.js': "const a = 'x';" }));
    const first = repo.scan('main.js');
    assert.ok(first);
    assert.deepStrictEqual(
        first.strings.map(s => s.value),
        ['x'],
    );
    assert.strictEqual(repo.scan('main.js'), first);
    assert.strictEqual(repo.scan('nope.js'), null);
});

test('in a git checkout, ignored files are left out', { skip: !hasGit }, () => {
    const dir = writeFiles(adapter({ '.gitignore': 'ignored.txt\n', 'ignored.txt': 'x', 'kept.txt': 'y' }));
    execFileSync('git', ['init', '-q'], { cwd: dir });
    const repo = loadRepo(dir);
    assert.ok(repo.files.includes('kept.txt'));
    assert.ok(!repo.files.includes('ignored.txt'));
    fs.rmSync(path.join(dir, 'kept.txt'));
    assert.ok(!loadRepo(dir).files.includes('kept.txt'));
});
