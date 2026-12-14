'use strict';
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { severityOf, sortFindings, oneLine } = require('./findings.js');

/**
 * @typedef {import('./findings.js').Finding} Finding
 * @typedef {{version: string | null, findings: Finding[], failed: string | null, log: string[]}} OfficialResult
 */

/** Runs git in dir; trimmed output, or null when git fails or is missing. */
function git(dir, args) {
    try {
        return execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
        return null;
    }
}

/**
 * @param {string} url any GitHub remote or web URL
 * @returns {string | null} https://github.com/<owner>/<repo>
 */
function normalizeGithubUrl(url) {
    const m = /github\.com[/:]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/.exec(String(url).trim());
    return m ? `https://github.com/${m[1]}/${m[2]}` : null;
}

/**
 * Which GitHub repository and branch the official checker should read.
 * Order: --repo/--branch, then the GitHub Actions context (head of a pull request), then the
 * local git remote "origin" and the current branch.
 *
 * @param {{dir: string, env: Record<string, string | undefined>, repo?: string, branch?: string}} options
 * @returns {{url: string | null, branch: string | null}}
 */
function resolveTarget({ dir, env, repo, branch }) {
    if (repo) {
        return { url: normalizeGithubUrl(repo), branch: branch || null };
    }
    if (env.GITHUB_ACTIONS === 'true' && env.GITHUB_REPOSITORY) {
        let fullName = env.GITHUB_REPOSITORY;
        let ref = env.GITHUB_REF_NAME || null;
        if (env.GITHUB_EVENT_PATH) {
            try {
                const event = JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));
                if (event.pull_request) {
                    fullName = event.pull_request.head.repo.full_name;
                    ref = event.pull_request.head.ref;
                }
            } catch {
                // no readable event: keep repository and ref of the run
            }
        }
        return { url: `https://github.com/${fullName}`, branch: branch || ref };
    }
    const remote = git(dir, ['remote', 'get-url', 'origin']);
    const current = git(dir, ['rev-parse', '--abbrev-ref', 'HEAD']);
    return {
        url: remote ? normalizeGithubUrl(remote) : null,
        branch: branch || (current && current !== 'HEAD' ? current : null),
    };
}

/**
 * Whether the local folder differs from what the official checker reads on GitHub.
 *
 * @param {string} dir
 * @returns {{uncommitted: boolean, unpushed: number | null} | null} null outside a git checkout
 */
function gitState(dir) {
    const status = git(dir, ['status', '--porcelain']);
    if (status === null) {
        return null;
    }
    const ahead = git(dir, ['rev-list', '--count', '@{u}..HEAD']);
    return { uncommitted: status !== '', unpushed: ahead === null ? null : Number(ahead) };
}

/**
 * @param {string} text e.g. "[E6013] README.md suggests ..."
 * @param {'error' | 'warning'} fallback severity for text without a code
 * @returns {Finding}
 */
function parseMessage(text, fallback) {
    const m = /^\[([EWS]\d{4})\]\s*/.exec(text);
    return m
        ? { code: m[1], severity: severityOf(m[1]), message: oneLine(text.slice(m[0].length)) }
        : { code: '', severity: fallback, message: oneLine(text) };
}

const CONSOLE_METHODS = /** @type {const} */ (['log', 'info', 'warn', 'error', 'debug']);
/** logs of the runs in progress; the console is replaced while there is at least one */
const activeLogs = new Set();
/** @type {Partial<Console>} */
let savedConsole = {};

/**
 * Sends console output into log until the returned function is called. Runs may overlap: the
 * console is replaced by the first and given back by the last.
 * Known limit: while runs overlap, each log gets the output of all of them.
 *
 * @param {string[]} log
 * @returns {() => void}
 */
function captureConsole(log) {
    if (!activeLogs.size) {
        savedConsole = Object.fromEntries(CONSOLE_METHODS.map(m => [m, console[m]]));
        const capture = (...args) => {
            const line = args.map(a => (typeof a === 'string' ? a : String(a))).join(' ');
            for (const l of activeLogs) {
                l.push(line);
            }
        };
        Object.assign(console, Object.fromEntries(CONSOLE_METHODS.map(m => [m, capture])));
    }
    activeLogs.add(log);
    return () => {
        activeLogs.delete(log);
        if (!activeLogs.size) {
            Object.assign(console, savedConsole);
        }
    };
}

/**
 * Runs the official RepoChecker through its Lambda handler. Its console output is collected in
 * log instead of being printed. Never throws: problems end up in failed.
 *
 * @param {{url: string, branch: string | null, githubToken?: string, handler?: Function}} options
 * @returns {Promise<OfficialResult>}
 */
async function runOfficial({ url, branch, githubToken, handler }) {
    /** @type {string[]} */
    const log = [];
    const release = captureConsole(log);
    try {
        const run = handler || require('@iobroker/repochecker').handler;
        const response = await new Promise((resolve, reject) => {
            try {
                run(
                    {
                        queryStringParameters: {
                            url,
                            branch: branch || undefined,
                            githubToken: githubToken || undefined,
                        },
                    },
                    null,
                    (err, res) => (err ? reject(err) : resolve(res)),
                );
            } catch (e) {
                reject(e);
            }
        });
        const body = typeof response.body === 'string' ? JSON.parse(response.body) : response.body;
        const findings = sortFindings([
            ...(body.errors || []).map(t => parseMessage(t, 'error')),
            ...(body.warnings || []).map(t => parseMessage(t, 'warning')),
        ]);
        return {
            version: body.version || null,
            findings,
            failed: body.result === 'OK' ? null : String(body.error || 'The official checker stopped with an error.'),
            log,
        };
    } catch (e) {
        return { version: null, findings: [], failed: e && e.message ? e.message : String(e), log };
    } finally {
        release();
    }
}

module.exports = { normalizeGithubUrl, resolveTarget, gitState, runOfficial };
