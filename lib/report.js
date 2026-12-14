'use strict';
const { sortFindings } = require('./findings.js');

/** @typedef {import('./findings.js').Finding} Finding */

function location(f) {
    return f.file ? `${f.file}${f.line ? `:${f.line}` : ''}` : '';
}

function allFindings(result) {
    return [...(result.official ? result.official.findings : []), ...result.findings];
}

function counts(findings) {
    const c = { error: 0, warning: 0, suggestion: 0 };
    for (const f of findings) {
        c[f.severity]++;
    }
    return c;
}

function summary(result) {
    const c = counts(allFindings(result));
    return `${c.error} errors, ${c.warning} warnings, ${c.suggestion} suggestions`;
}

function gitNote(result) {
    const s = result.gitState;
    if (!result.official || !s) {
        return null;
    }
    if (s.branch && s.unpushed === null && result.target && result.target.branch === s.branch) {
        return `Note: the local branch ${s.branch} has no upstream branch, so it may not exist on GitHub. The official checker reads the repository on GitHub, the rules read the local folder.`;
    }
    if (s.uncommitted || s.unpushed) {
        return 'Note: the official checker reads the repository on GitHub, the rules read the local folder. Local changes that are not pushed yet are only seen by the rules.';
    }
    return null;
}

function toText(result) {
    const lines = [];
    if (result.official) {
        const where =
            result.target && result.target.url
                ? ` (${result.target.url}${result.target.branch ? `, branch ${result.target.branch}` : ''})`
                : '';
        lines.push(`Official RepoChecker${result.official.version ? ` ${result.official.version}` : ''}${where}`);
        if (result.official.failed) {
            lines.push(`  official checker failed: ${result.official.failed}`);
        }
        for (const f of result.official.findings) {
            lines.push(`  [${f.code || '-'}] ${f.message}`);
        }
        if (!result.official.findings.length && !result.official.failed) {
            lines.push('  no findings');
        }
        lines.push('');
    }
    lines.push(`iobroker-precheck ${result.version} rules`);
    for (const f of result.findings) {
        lines.push(`  [${f.code}] ${f.file ? `${location(f)}: ` : ''}${f.message}`);
    }
    if (!result.findings.length) {
        lines.push('  no findings');
    }
    lines.push('', summary(result));
    const note = gitNote(result);
    if (note) {
        lines.push(note);
    }
    return `${lines.join('\n')}\n`;
}

function toJson(result) {
    const official = result.official && {
        version: result.official.version,
        failed: result.official.failed,
        findings: result.official.findings,
    };
    return `${JSON.stringify({ ...result, official }, null, 2)}\n`;
}

/** Text from the repository as plain Markdown text: no HTML, no table breaks. */
function cell(text) {
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\|/g, '\\|')
        .replace(/\r?\n/g, ' ');
}

function toMarkdown(result) {
    const lines = ['## iobroker-precheck', '', summary(result), ''];
    if (result.official && result.official.failed) {
        lines.push(`> Official checker failed: ${cell(result.official.failed)}`, '');
    }
    const rows = [
        ...(result.official ? result.official.findings.map(f => ({ ...f, source: 'RepoChecker' })) : []),
        ...result.findings.map(f => ({ ...f, source: 'precheck' })),
    ];
    if (rows.length) {
        lines.push('| Code | Source | Location | Message |', '|---|---|---|---|');
        for (const f of rows) {
            lines.push(`| ${f.code || '-'} | ${f.source} | ${cell(location(f))} | ${cell(f.message)} |`);
        }
    } else {
        lines.push('No findings.');
    }
    const note = gitNote(result);
    if (note) {
        lines.push('', cell(note));
    }
    lines.push(
        '',
        '_iobroker-precheck is not an official ioBroker tool. A clean run does not mean the adapter will be accepted._',
    );
    return `${lines.join('\n')}\n`;
}

const COMMAND = { error: 'error', warning: 'warning', suggestion: 'notice' };

function escapeData(text) {
    return String(text).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

function escapeProperty(text) {
    return escapeData(text).replace(/:/g, '%3A').replace(/,/g, '%2C');
}

/**
 * GitHub Actions workflow commands for rule findings that name a file.
 *
 * @param {any} result
 * @param {string} prefix path of the checked folder relative to the workspace ('' for the root)
 */
function toAnnotations(result, prefix) {
    const lines = sortFindings(result.findings)
        .filter(f => f.file)
        .map(f => {
            const file = prefix ? `${prefix}/${f.file}` : f.file;
            return `::${COMMAND[f.severity]} file=${escapeProperty(file)}${f.line ? `,line=${f.line}` : ''},title=${escapeProperty(f.code)}::${escapeData(f.message)}`;
        });
    return lines.length ? `${lines.join('\n')}\n` : '';
}

/**
 * Text framed so that the GitHub Actions runner executes no workflow command inside it.
 *
 * @param {string} text
 * @param {string} token unguessable, e.g. crypto.randomUUID()
 */
function withoutCommands(text, token) {
    return `::stop-commands::${token}\n${text.endsWith('\n') ? text : `${text}\n`}::${token}::\n`;
}

module.exports = { toText, toJson, toMarkdown, toAnnotations, withoutCommands };
