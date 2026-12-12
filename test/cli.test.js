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
