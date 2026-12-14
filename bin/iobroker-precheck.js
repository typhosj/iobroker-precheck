#!/usr/bin/env node
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');
const { precheck, exitCode } = require('../lib/run.js');
const report = require('../lib/report.js');

const USAGE = `Usage: iobroker-precheck [path] [options]

Runs the official ioBroker RepoChecker and the iobroker-precheck rules on an adapter folder
(default: the current folder). iobroker-precheck is not an official ioBroker tool.

Options:
  --repo <url>            GitHub repository for the official checker (default: git remote "origin")
  --branch <name>         branch for the official checker (default: the current branch;
                          with --repo the default branch of that repository)
  --github-token <token>  token for GitHub API calls (default: environment variable GITHUB_TOKEN)
  --no-official           run only the iobroker-precheck rules
  --fail-on <level>       error (default), warning or never
  --json                  print the result as JSON
  --markdown              print the result as Markdown
  -h, --help              show this help
  -v, --version           show the version
`;

async function main(argv) {
    let parsed;
    try {
        parsed = parseArgs({
            args: argv,
            allowPositionals: true,
            options: {
                repo: { type: 'string' },
                branch: { type: 'string' },
                'github-token': { type: 'string' },
                'no-official': { type: 'boolean', default: false },
                'fail-on': { type: 'string', default: 'error' },
                json: { type: 'boolean', default: false },
                markdown: { type: 'boolean', default: false },
                help: { type: 'boolean', short: 'h', default: false },
                version: { type: 'boolean', short: 'v', default: false },
            },
        });
    } catch (e) {
        process.stderr.write(`${e.message}\n\n${USAGE}`);
        return 2;
    }
    const { values, positionals } = parsed;
    if (values.help) {
        process.stdout.write(USAGE);
        return 0;
    }
    if (values.version) {
        process.stdout.write(`${require('../package.json').version}\n`);
        return 0;
    }
    const failOn = /** @type {'error' | 'warning' | 'never'} */ (values['fail-on']);
    if (!['error', 'warning', 'never'].includes(failOn)) {
        process.stderr.write('--fail-on must be error, warning or never.\n');
        return 2;
    }
    if (positionals.length > 1) {
        process.stderr.write(`Only one path is allowed.\n\n${USAGE}`);
        return 2;
    }
    const dir = path.resolve(positionals[0] || '.');
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
        process.stderr.write(`Not a folder: ${dir}\n`);
        return 2;
    }

    const result = await precheck({
        dir,
        official: !values['no-official'],
        repo: values.repo,
        branch: values.branch,
        githubToken: values['github-token'],
        env: process.env,
    });

    const inActions = process.env.GITHUB_ACTIONS === 'true';
    // In GitHub Actions, text that quotes repository content is printed with workflow commands
    // switched off, so a line in it cannot pose as a command. With --json stdout must stay pure
    // JSON, so no workflow commands there.
    const token = crypto.randomUUID();
    const quoted = text => (inActions ? report.withoutCommands(text, token) : text);
    if (inActions && !values.json && result.official && result.official.log.length) {
        process.stdout.write(
            `::group::Output of the official RepoChecker\n${quoted(result.official.log.join('\n'))}::endgroup::\n`,
        );
    }
    if (values.json) {
        process.stdout.write(report.toJson(result));
    } else if (values.markdown) {
        process.stdout.write(quoted(report.toMarkdown(result)));
    } else {
        process.stdout.write(quoted(report.toText(result)));
    }
    if (inActions) {
        const prefix = path
            .relative(process.env.GITHUB_WORKSPACE || dir, dir)
            .split(path.sep)
            .join('/');
        if (!values.json) {
            process.stdout.write(report.toAnnotations(result, prefix));
        }
        if (process.env.GITHUB_STEP_SUMMARY) {
            fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.toMarkdown(result));
        }
    }
    const all = [...(result.official ? result.official.findings : []), ...result.findings];
    return exitCode(all, Boolean(result.official && result.official.failed), failOn);
}

main(process.argv.slice(2)).then(
    code => {
        process.exitCode = code;
    },
    err => {
        process.stderr.write(`${err && err.stack ? err.stack : err}\n`);
        process.exitCode = 2;
    },
);
