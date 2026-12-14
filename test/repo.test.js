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

test('a JavaScript adapter with TypeScript in src/ keeps its backend', () => {
    const repo = makeRepo(adapter({ 'lib/tools.js': '', 'src/App.tsx': '', 'src/index.ts': '' }));
    assert.deepStrictEqual(repo.sourceFiles, ['lib/tools.js', 'main.js', 'src/App.tsx', 'src/index.ts']);
    // main pointing into lib/ is source too
    const lib = makeRepo(
        adapter({
            'package.json': { name: 'iobroker.demo', main: './lib/main.js' },
            'lib/main.js': '',
            'src/App.tsx': '',
        }),
    );
    assert.deepStrictEqual(lib.sourceFiles, ['lib/main.js', 'main.js', 'src/App.tsx']);
});

test('.mts and .cts in src/ mean TypeScript, dist/ and .d.mts are no source', () => {
    for (const ext of ['mts', 'cts']) {
        const repo = makeRepo(
            adapter({
                'package.json': { name: 'iobroker.demo', main: 'build/main.js' },
                [`src/main.${ext}`]: '',
                [`src/types.d.${ext}`]: '',
                'lib/old.js': '',
            }),
        );
        assert.deepStrictEqual(repo.sourceFiles, [`src/main.${ext}`], ext);
    }
    const dist = makeRepo(
        adapter({
            'package.json': { name: 'iobroker.demo', main: 'dist/main.js' },
            'dist/main.js': '',
            'src/main.ts': '',
        }),
    );
    assert.deepStrictEqual(dist.sourceFiles, ['src/main.ts']);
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

test('a folder ignored by a surrounding checkout is walked', { skip: !hasGit }, () => {
    const parent = writeFiles({ '.gitignore': 'adapter/\n' });
    execFileSync('git', ['init', '-q'], { cwd: parent });
    const dir = path.join(parent, 'adapter');
    fs.cpSync(writeFiles(adapter({ 'lib/a.js': '' })), dir, { recursive: true });
    assert.deepStrictEqual(loadRepo(dir).files, ['io-package.json', 'lib/a.js', 'main.js', 'package.json']);
    // an untracked folder that is not ignored still comes from git, with its own .gitignore
    fs.writeFileSync(path.join(parent, '.gitignore'), '');
    fs.writeFileSync(path.join(dir, '.gitignore'), 'lib/\n');
    assert.deepStrictEqual(loadRepo(dir).files, ['.gitignore', 'io-package.json', 'main.js', 'package.json']);
});

test('a git file list over 1 MiB still honours .gitignore', { skip: !hasGit }, () => {
    const dir = writeFiles(adapter({ '.gitignore': '*.bak\n', 'old.bak': 'x' }));
    execFileSync('git', ['init', '-q'], { cwd: dir });
    // index entries without files on disk make the output of git ls-files large, quickly
    const empty = 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391';
    const lines = Array.from(
        { length: 5000 },
        (_, i) => `100644 ${empty}\tgone/${String(i).padStart(5, '0')}${'x'.repeat(230)}`,
    );
    execFileSync('git', ['update-index', '--index-info'], { cwd: dir, input: `${lines.join('\n')}\n` });
    const repo = loadRepo(dir);
    assert.deepStrictEqual(repo.files, ['.gitignore', 'io-package.json', 'main.js', 'package.json']);
});

test('symbolic links are left out and do not stop loading', t => {
    const outside = writeFiles({ 'secret.js': "const s = '/opt/iobroker';" });
    const files = adapter({ 'lib/a.js': '' });
    const make = () => {
        const dir = writeFiles(files);
        fs.symlinkSync(path.join(outside, 'secret.js'), path.join(dir, 'lib', 'outside.js'));
        fs.symlinkSync('loop.js', path.join(dir, 'lib', 'loop.js'));
        fs.symlinkSync(path.join(dir, 'missing.js'), path.join(dir, 'lib', 'dangling.js'));
        fs.symlinkSync(outside, path.join(dir, 'linked-dir'), 'junction');
        return dir;
    };
    let dir;
    try {
        dir = make();
    } catch (e) {
        t.skip(`cannot create symbolic links here: ${e.code}`);
        return;
    }
    const expected = ['io-package.json', 'lib/a.js', 'main.js', 'package.json'];
    assert.deepStrictEqual(loadRepo(dir).files, expected);
    if (hasGit) {
        const tracked = make();
        execFileSync('git', ['init', '-q'], { cwd: tracked });
        execFileSync('git', ['add', '-A'], { cwd: tracked });
        assert.deepStrictEqual(loadRepo(tracked).files, expected);
    }
});

test('a file that cannot be read reads as missing', () => {
    const dir = writeFiles(adapter({ 'lib/a.js': 'x' }));
    const repo = loadRepo(dir);
    fs.rmSync(path.join(dir, 'lib', 'a.js'));
    assert.strictEqual(repo.read('lib/a.js'), null);
    assert.strictEqual(repo.readBuffer('lib/a.js'), null);
    assert.strictEqual(repo.scan('lib/a.js'), null);
    assert.strictEqual(repo.has('lib/a.js'), true);
});
