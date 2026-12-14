'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { severityOf, sortFindings, oneLine } = require('./findings.js');
const { loadRepo } = require('./repo.js');
const official = require('./official.js');

/**
 * @typedef {import('./findings.js').Finding} Finding
 * @typedef {{code: string, title: string, supersededBy: string[], check: (repo: import('./repo.js').Repo) => {message: string, file?: string, line?: number}[]}} Rule
 */

/**
 * Loads every rule file (named like PW5101.js) of a folder, sorted by code.
 *
 * @param {string} [dir]
 * @returns {Rule[]}
 */
function loadRules(dir = path.join(__dirname, 'rules')) {
    if (!fs.existsSync(dir)) {
        return [];
    }
    return fs
        .readdirSync(dir)
        .filter(f => /^P[EWS]\d{4}\.js$/.test(f))
        .sort()
        .map(f => require(path.join(dir, f)));
}

/**
 * Runs the rules. A rule that throws or returns something other than a list of findings is
 * reported as PE9999 and does not stop the others.
 *
 * @param {import('./repo.js').Repo} repo
 * @param {Rule[]} rules
 * @returns {Finding[]}
 */
function runRules(repo, rules) {
    /** @type {Finding[]} */
    const findings = [];
    for (const rule of rules) {
        try {
            const result = rule.check(repo) || [];
            if (!Array.isArray(result)) {
                throw new Error('result is not a list');
            }
            findings.push(
                ...result.map(f => {
                    if (!f || typeof f.message !== 'string') {
                        throw new Error('finding without message');
                    }
                    return {
                        code: rule.code,
                        severity: severityOf(rule.code),
                        message: oneLine(f.message),
                        ...(typeof f.file === 'string' && f.file ? { file: f.file } : {}),
                        ...(typeof f.line === 'number' && Number.isInteger(f.line) && f.line > 0
                            ? { line: f.line }
                            : {}),
                    };
                }),
            );
        } catch (e) {
            findings.push({
                code: 'PE9999',
                severity: 'error',
                message: oneLine(
                    `Rule ${rule.code} failed: ${e && e.message ? e.message : e}. Please report this as a bug of iobroker-precheck.`,
                ),
            });
        }
    }
    return sortFindings(findings);
}

/**
 * Drops the findings of rules whose official counterpart (supersededBy) was reported.
 *
 * @param {Finding[]} findings
 * @param {Rule[]} rules
 * @param {Set<string>} officialCodes
 */
function dropSuperseded(findings, rules, officialCodes) {
    const silenced = new Set(rules.filter(r => r.supersededBy.some(c => officialCodes.has(c))).map(r => r.code));
    return findings.filter(f => !silenced.has(f.code));
}

/**
 * @param {Finding[]} findings official and rule findings together
 * @param {boolean} officialFailed
 * @param {'error' | 'warning' | 'never'} failOn
 * @returns {0 | 1}
 */
function exitCode(findings, officialFailed, failOn) {
    if (failOn === 'never') {
        return 0;
    }
    if (officialFailed || findings.some(f => f.severity === 'error')) {
        return 1;
    }
    if (failOn === 'warning' && findings.some(f => f.severity === 'warning')) {
        return 1;
    }
    return 0;
}

/**
 * Runs the rules and, if wanted, the official checker.
 *
 * @param {{dir: string, official: boolean, repo?: string, branch?: string, githubToken?: string, env?: Record<string, string | undefined>, handler?: Function}} options
 */
async function precheck(options) {
    const env = options.env || process.env;
    const repo = loadRepo(options.dir);
    const rules = loadRules();
    let findings = runRules(repo, rules);
    let officialResult = null;
    let target = null;
    let state = null;
    if (options.official) {
        target = official.resolveTarget({ dir: repo.dir, env, repo: options.repo, branch: options.branch });
        state = official.gitState(repo.dir);
        officialResult = target.url
            ? await official.runOfficial({
                  url: target.url,
                  branch: target.branch,
                  githubToken: options.githubToken || env.GITHUB_TOKEN,
                  handler: options.handler,
              })
            : {
                  version: null,
                  findings: [],
                  failed:
                      target.problem || 'Cannot determine the GitHub repository. Use --repo <url> or --no-official.',
                  log: [],
              };
        findings = dropSuperseded(findings, rules, new Set(officialResult.findings.map(f => f.code)));
    }
    return {
        version: require('../package.json').version,
        target,
        gitState: state,
        official: officialResult,
        findings,
    };
}

module.exports = { loadRules, runRules, dropSuperseded, exitCode, precheck };
