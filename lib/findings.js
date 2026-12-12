'use strict';

const SEVERITY = { E: 'error', W: 'warning', S: 'suggestion' };

/**
 * @typedef {'error' | 'warning' | 'suggestion'} Severity
 * @typedef {{code: string, severity: Severity, message: string, file?: string, line?: number}} Finding
 */

/**
 * Severity from a code such as "PW5101" (iobroker-precheck) or "E6013" (RepoChecker).
 *
 * @param {string} code
 * @returns {Severity}
 */
function severityOf(code) {
    const letter = code.startsWith('P') ? code[1] : code[0];
    return SEVERITY[letter] || 'warning';
}

function compare(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Sorted copy: by code, file, line, message. Plain comparison keeps the order independent of
 * the locale.
 *
 * @param {Finding[]} list
 * @returns {Finding[]}
 */
function sortFindings(list) {
    return [...list].sort(
        (a, b) =>
            compare(a.code, b.code) ||
            compare(a.file || '', b.file || '') ||
            (a.line || 0) - (b.line || 0) ||
            compare(a.message, b.message),
    );
}

/**
 * Message on one line. A line break in a message could start a GitHub Actions workflow command
 * when the report is printed.
 *
 * @param {string} text
 */
function oneLine(text) {
    return String(text).replace(/\s*[\r\n]+\s*/g, ' ');
}

module.exports = { severityOf, sortFindings, oneLine };
