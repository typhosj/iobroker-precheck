'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { writeFiles } = require('./helpers.js');
const { normalizeGithubUrl, resolveTarget, gitState, runOfficial } = require('../lib/official.js');

const hasGit = (() => {
    try {
        execFileSync('git', ['--version'], { stdio: 'ignore' });
        return true;
    } catch {
        return false;
    }
})();

const stub = body => (request, ctx, callback) => {
    console.log('noise from the checker');
    callback(null, { statusCode: 200, body: JSON.stringify(body) });
};

test('normalizeGithubUrl', () => {
    assert.strictEqual(normalizeGithubUrl('git@github.com:me/ioBroker.x.git'), 'https://github.com/me/ioBroker.x');
    assert.strictEqual(normalizeGithubUrl('https://github.com/me/ioBroker.x.git'), 'https://github.com/me/ioBroker.x');
    assert.strictEqual(normalizeGithubUrl('https://github.com/me/ioBroker.x/'), 'https://github.com/me/ioBroker.x');
    assert.strictEqual(normalizeGithubUrl('git+https://github.com/me/x.git'), 'https://github.com/me/x');
    assert.strictEqual(normalizeGithubUrl('https://gitlab.com/me/x'), null);
});

test('runOfficial parses codes, maps severity by letter and captures console output', async () => {
    const before = console.log;
    const result = await runOfficial({
        url: 'https://github.com/me/x',
        branch: null,
        githubToken: '',
        handler: stub({
            result: 'OK',
            version: '5.24.4',
            errors: ['[E6013] README bad', '[W1234] remapped warning'],
            warnings: ['[S0052] suggestion', 'text without code'],
        }),
    });
    assert.strictEqual(console.log, before);
    assert.strictEqual(result.failed, null);
    assert.strictEqual(result.version, '5.24.4');
    assert.deepStrictEqual(result.log, ['noise from the checker']);
    assert.deepStrictEqual(
        result.findings.map(f => [f.code, f.severity, f.message]),
        [
            ['', 'warning', 'text without code'],
            ['E6013', 'error', 'README bad'],
            ['S0052', 'suggestion', 'suggestion'],
            ['W1234', 'warning', 'remapped warning'],
        ],
    );
});

test('overlapping runs give the console back, whichever ends last', async () => {
    const before = Object.fromEntries(['log', 'info', 'warn', 'error', 'debug'].map(m => [m, console[m]]));
    // a handler that answers when its gate opens, so the order of the ends is under control
    const gated = text => {
        let open = /** @param {unknown} [_] */ _ => {};
        const gate = new Promise(resolve => (open = resolve));
        const handler = (request, ctx, callback) => {
            console.warn(text);
            gate.then(() => callback(null, { body: { result: 'OK', errors: [], warnings: [] } }));
        };
        return { handler, open };
    };
    for (const order of [
        ['a', 'b', 'c'],
        ['c', 'b', 'a'],
        ['b', 'a', 'c'],
    ]) {
        const runs = Object.fromEntries(['a', 'b', 'c'].map(k => [k, gated(k)]));
        const results = Object.fromEntries(
            Object.entries(runs).map(([k, r]) => [k, runOfficial({ url: 'u', branch: null, handler: r.handler })]),
        );
        for (const k of order) {
            runs[k].open();
            await results[k];
        }
        for (const m of Object.keys(before)) {
            assert.strictEqual(console[m], before[m], `${m} after ${order.join('')}`);
        }
        // each run saw at least its own output
        for (const k of ['a', 'b', 'c']) {
            assert.ok((await results[k]).log.includes(k), k);
        }
    }
});

test('runOfficial passes url, branch and token to the handler', async () => {
    let seen;
    await runOfficial({
        url: 'https://github.com/me/x',
        branch: 'dev',
        githubToken: 'tok',
        handler: (request, ctx, callback) => {
            seen = request.queryStringParameters;
            callback(null, { body: JSON.stringify({ result: 'OK', errors: [], warnings: [] }) });
        },
    });
    assert.deepStrictEqual(seen, { url: 'https://github.com/me/x', branch: 'dev', githubToken: 'tok' });
});

test('runOfficial reports a global error and a throwing handler as failed', async () => {
    const global = await runOfficial({
        url: 'u',
        branch: null,
        githubToken: '',
        handler: stub({ result: 'Errors found', error: 'rate limit', errors: ['[E9999] GLOBAL ERROR'], warnings: [] }),
    });
    assert.strictEqual(global.failed, 'rate limit');
    assert.strictEqual(global.findings[0].code, 'E9999');

    const before = console.error;
    const thrown = await runOfficial({
        url: 'u',
        branch: null,
        githubToken: '',
        handler: () => {
            throw new Error('offline');
        },
    });
    assert.strictEqual(thrown.failed, 'offline');
    assert.deepStrictEqual(thrown.findings, []);
    assert.strictEqual(console.error, before);
});

test('resolveTarget prefers the repo option', () => {
    assert.deepStrictEqual(resolveTarget({ dir: '.', env: {}, repo: 'https://github.com/a/b.git', branch: 'x' }), {
        url: 'https://github.com/a/b',
        branch: 'x',
    });
});

test('resolveTarget in GitHub Actions uses the head of a pull request', () => {
    const dir = writeFiles({
        'event.json': { pull_request: { head: { ref: 'feature', repo: { full_name: 'fork/x' } } } },
    });
    const env = {
        GITHUB_ACTIONS: 'true',
        GITHUB_REPOSITORY: 'owner/x',
        GITHUB_REF_NAME: '12/merge',
        GITHUB_EVENT_PATH: path.join(dir, 'event.json'),
    };
    assert.deepStrictEqual(resolveTarget({ dir, env }), { url: 'https://github.com/fork/x', branch: 'feature' });
    const push = { GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'owner/x', GITHUB_REF_NAME: 'main' };
    assert.deepStrictEqual(resolveTarget({ dir, env: push }), { url: 'https://github.com/owner/x', branch: 'main' });
});

test('resolveTarget in GitHub Actions reports a pull request whose fork is gone', () => {
    const env = event => ({
        GITHUB_ACTIONS: 'true',
        GITHUB_REPOSITORY: 'owner/x',
        GITHUB_REF_NAME: '12/merge',
        GITHUB_EVENT_PATH: path.join(writeFiles({ 'event.json': event }), 'event.json'),
    });
    const gone = [
        { pull_request: { head: { ref: 'feature', repo: null } } },
        { pull_request: { head: { ref: 'feature' } } },
        { pull_request: { head: { ref: 'feature', repo: { full_name: 5 } } } },
        { pull_request: { head: null } },
        { pull_request: {} },
    ];
    for (const event of gone) {
        const target = resolveTarget({ dir: '.', env: env(event), branch: 'other' });
        assert.strictEqual(target.url, null, JSON.stringify(event));
        assert.match(String(target.problem), /no longer exists/);
    }
    // a head without a branch name: the default branch of the head repository
    assert.deepStrictEqual(
        resolveTarget({ dir: '.', env: env({ pull_request: { head: { repo: { full_name: 'f/x' } } } }) }),
        {
            url: 'https://github.com/f/x',
            branch: null,
        },
    );
    // an unreadable event or one without pull_request: repository and ref of the run
    for (const event of ['{ broken', { push: {} }]) {
        assert.deepStrictEqual(resolveTarget({ dir: '.', env: env(event) }), {
            url: 'https://github.com/owner/x',
            branch: '12/merge',
        });
    }
});

test('resolveTarget outside git and Actions finds nothing', () => {
    assert.deepStrictEqual(resolveTarget({ dir: writeFiles({ a: 'b' }), env: {} }), { url: null, branch: null });
});

test('resolveTarget and gitState read a local git checkout', { skip: !hasGit }, () => {
    const dir = writeFiles({ 'a.txt': 'x' });
    const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
    git('init', '-q', '-b', 'work');
    git('remote', 'add', 'origin', 'git@github.com:me/ioBroker.y.git');
    assert.deepStrictEqual(resolveTarget({ dir, env: {} }), { url: 'https://github.com/me/ioBroker.y', branch: null });
    assert.deepStrictEqual(gitState(dir), { uncommitted: true, unpushed: null, branch: null });
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '-m', 'init');
    assert.deepStrictEqual(resolveTarget({ dir, env: {} }), {
        url: 'https://github.com/me/ioBroker.y',
        branch: 'work',
    });
    assert.deepStrictEqual(gitState(dir), { uncommitted: false, unpushed: null, branch: 'work' });
    fs.writeFileSync(path.join(dir, 'b.txt'), 'y');
    assert.strictEqual(gitState(dir)?.uncommitted, true);
});

test('gitState counts unpushed commits and has no branch when detached', { skip: !hasGit }, () => {
    const remote = writeFiles({});
    execFileSync('git', ['init', '-q', '--bare'], { cwd: remote });
    const dir = writeFiles({ 'a.txt': 'x' });
    const git = (...args) =>
        execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
            cwd: dir,
            stdio: 'ignore',
        });
    git('init', '-q', '-b', 'work');
    git('add', '.');
    git('commit', '-q', '-m', 'one');
    git('remote', 'add', 'origin', remote);
    git('push', '-q', '-u', 'origin', 'work');
    assert.deepStrictEqual(gitState(dir), { uncommitted: false, unpushed: 0, branch: 'work' });
    git('commit', '-q', '--allow-empty', '-m', 'two');
    assert.deepStrictEqual(gitState(dir), { uncommitted: false, unpushed: 1, branch: 'work' });
    git('checkout', '-q', '--detach');
    assert.deepStrictEqual(gitState(dir), { uncommitted: false, unpushed: null, branch: null });
});

test('gitState outside git is null', () => {
    assert.strictEqual(gitState(writeFiles({ a: 'b' })), null);
});

test('runOfficial puts every message on one line', async () => {
    const result = await runOfficial({
        url: 'u',
        branch: null,
        githubToken: '',
        handler: stub({ result: 'OK', errors: ['[E6013] README\n::error file=x::spoofed'], warnings: ['a\r\nb'] }),
    });
    assert.deepStrictEqual(
        result.findings.map(f => f.message),
        ['a b', 'README ::error file=x::spoofed'],
    );
});
