'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { writeFiles, adapter } = require('./helpers.js');

const BIN = path.join(__dirname, '..', 'bin', 'iobroker-precheck.js');

/** Runs the CLI outside GitHub Actions, even when the tests themselves run in Actions. */
function cli(args, extraEnv = {}) {
    /** @type {Record<string, string | undefined>} */
    const env = { ...process.env, GITHUB_ACTIONS: 'false', ...extraEnv };
    if (!('GITHUB_STEP_SUMMARY' in extraEnv)) {
        delete env.GITHUB_STEP_SUMMARY;
    }
    return spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', env });
}

test('--help and --version', () => {
    const help = cli(['--help']);
    assert.strictEqual(help.status, 0);
    assert.match(help.stdout, /Usage: iobroker-precheck/);
    assert.match(help.stdout, /with --repo the default branch of that repository/);
    const version = cli(['-v']);
    assert.strictEqual(version.status, 0);
    assert.strictEqual(version.stdout.trim(), require('../package.json').version);
});

test('wrong usage exits with 2', () => {
    assert.strictEqual(cli(['--fail-on', 'sometimes', writeFiles(adapter())]).status, 2);
    assert.strictEqual(cli(['--unknown']).status, 2);
    assert.strictEqual(cli([path.join(writeFiles({}), 'missing')]).status, 2);
    assert.strictEqual(cli(['a', 'b']).status, 2);
});

test('text and json output without the official checker', () => {
    const dir = writeFiles(adapter());
    const text = cli([dir, '--no-official']);
    assert.strictEqual(text.status, 0, text.stderr);
    assert.match(text.stdout, /iobroker-precheck .* rules/);
    const json = cli([dir, '--no-official', '--json']);
    assert.strictEqual(json.status, 0, json.stderr);
    assert.strictEqual(JSON.parse(json.stdout).official, null);
    const md = cli([dir, '--no-official', '--markdown']);
    assert.match(md.stdout, /^## iobroker-precheck/);
});

test('in GitHub Actions the summary file gets the Markdown report', () => {
    const dir = writeFiles(adapter());
    const summaryFile = path.join(writeFiles({}), 'summary.md');
    const run = cli([dir, '--no-official'], {
        GITHUB_ACTIONS: 'true',
        GITHUB_STEP_SUMMARY: summaryFile,
        GITHUB_WORKSPACE: dir,
    });
    assert.strictEqual(run.status, 0, run.stderr);
    assert.match(fs.readFileSync(summaryFile, 'utf8'), /## iobroker-precheck/);
});

test('with --json in GitHub Actions stdout is pure JSON', () => {
    const dir = writeFiles(adapter());
    const run = cli([dir, '--no-official', '--json'], { GITHUB_ACTIONS: 'true', GITHUB_WORKSPACE: dir });
    assert.strictEqual(run.status, 0, run.stderr);
    assert.doesNotThrow(() => JSON.parse(run.stdout));
});

// no remote can be determined, so no network is used
test('exit code 1 on a failed official run, 0 with --fail-on never', () => {
    const dir = writeFiles(adapter());
    const env = { GITHUB_REPOSITORY: '' };
    const failed = cli([dir], env);
    assert.strictEqual(failed.status, 1, failed.stdout + failed.stderr);
    assert.match(failed.stdout, /official checker failed/);
    assert.strictEqual(cli([dir, '--fail-on', 'never'], env).status, 0);
});

test('exit code follows the severity of rule findings and --fail-on', () => {
    // PE1002 (error): the PNG icon is an SVG
    const error = writeFiles(adapter({ 'admin/demo.png': '<svg xmlns="http://www.w3.org/2000/svg"></svg>' }));
    const run = cli([error, '--no-official']);
    assert.strictEqual(run.status, 1, run.stdout + run.stderr);
    assert.match(run.stdout, /\[PE1002\]/);
    assert.strictEqual(cli([error, '--no-official', '--fail-on', 'never']).status, 0);
    // PW9001 (warning) alone: 0 by default, 1 with --fail-on warning
    const warning = writeFiles(adapter({ 'notes.bak': 'x' }));
    assert.strictEqual(cli([warning, '--no-official']).status, 0);
    assert.strictEqual(cli([warning, '--no-official', '--fail-on', 'warning']).status, 1);
    // no findings: 0 even with --fail-on warning
    assert.strictEqual(cli([writeFiles(adapter()), '--no-official', '--fail-on', 'warning']).status, 0);
});

test('in GitHub Actions the annotation path is relative to the workspace', () => {
    const workspace = writeFiles({});
    const dir = path.join(workspace, 'sub', 'fixture');
    fs.cpSync(path.join(__dirname, 'action-fixture'), dir, { recursive: true });
    const run = cli([dir, '--no-official'], { GITHUB_ACTIONS: 'true', GITHUB_WORKSPACE: workspace });
    assert.match(run.stdout, /^::\w+ [^\n]*file=sub\/fixture\/notes\.bak/m);
});

test('in GitHub Actions a string literal with a line break cannot inject workflow commands', () => {
    const dir = writeFiles(
        adapter({ 'main.js': "'use strict';\nconst dir = '/opt/iobroker\\n::error file=main.js::spoofed';\n" }),
    );
    const run = cli([dir, '--no-official'], { GITHUB_ACTIONS: 'true', GITHUB_WORKSPACE: dir });
    assert.doesNotMatch(run.stdout, /^::error file=main\.js::spoofed/m);
    // the report is printed with workflow commands switched off, the real annotations after it
    const m = /^::stop-commands::([0-9a-f-]{36})\n[\s\S]*?^::\1::\n([\s\S]*)$/m.exec(run.stdout);
    assert.ok(m, run.stdout);
    assert.match(m[2], /^::warning file=main\.js,line=2,title=PW5112::/m);
});
