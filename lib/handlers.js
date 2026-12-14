'use strict';
const { closingIndex, lineAt } = require('./source.js');

const METHOD = { stateChange: 'onStateChange', objectChange: 'onObjectChange', message: 'onMessage' };
// Known limit: a parameter list with a default value containing ) is missed. Only this.on and
// adapter.on count as registrations; other emitters are ignored.
const PARAMS = String.raw`(?:\([^)]*\)|[A-Za-z_$][\w$]*)`;
const FUNC = String.raw`(?:async\s+)?(?:function\b[^(]*)?${PARAMS}\s*(?::[^{=;]*)?(?:=>\s*)?\{`;

/**
 * Body ranges of the handlers for event in one tokenized file.
 *
 * @param {ReturnType<typeof import('./source.js').tokenize>} scan
 * @param {'stateChange' | 'objectChange' | 'message'} event
 * @returns {{ line: number, start: number, end: number }[]}
 */
function handlerBodies(scan, event) {
    const method = METHOD[event];
    const patterns = [
        new RegExp(String.raw`\b${method}\s*\([^)]*\)\s*(?::[^{;]*)?\{`, 'g'),
        new RegExp(String.raw`\b${method}\s*=\s*${FUNC}`, 'g'),
        new RegExp(String.raw`\b(?:this|adapter)\s*\.on\(\s*(['"\`])${event}\1\s*,\s*${FUNC}`, 'g'),
        new RegExp(String.raw`\b${event}\s*:\s*${FUNC}`, 'g'),
    ];
    const found = new Map();
    for (const re of patterns) {
        for (const m of scan.code.matchAll(re)) {
            const open = m.index + m[0].length - 1;
            const close = closingIndex(scan.bare, open);
            // a match must start in code, not inside a string or comment
            if (close > open && scan.bare[m.index] === scan.code[m.index] && !found.has(open)) {
                found.set(open, { line: lineAt(scan.code, m.index), start: open + 1, end: close });
            }
        }
    }
    return [...found.values()].sort((a, b) => a.start - b.start);
}

// the receiver chain (this.log, this.adapter.log) is blanked with the call
const LOG_CALL = /(?:[\w$]+\s*\.\s*)*\b(?:log|console)\s*\.\s*(?:silly|debug|info|warn|error|log)\s*\(/g;

/**
 * bare with every log and console call blanked.
 *
 * @param {string} bare
 */
function stripLogCalls(bare) {
    const chars = bare.split('');
    for (const m of bare.matchAll(LOG_CALL)) {
        const close = closingIndex(bare, m.index + m[0].length - 1);
        for (let i = m.index; i <= (close < 0 ? m.index + m[0].length - 1 : close); i++) {
            if (chars[i] !== '\n') {
                chars[i] = ' ';
            }
        }
    }
    return chars.join('');
}

/**
 * Whether a stripped body holds nothing but conditions, else, return, braces and semicolons.
 *
 * @param {string} stripped
 */
function isOnlyLogging(stripped) {
    let rest = stripped;
    for (let m; (m = /\bif\s*\(/.exec(rest));) {
        const close = closingIndex(rest, m.index + m[0].length - 1);
        if (close < 0) {
            return false;
        }
        rest = rest.slice(0, m.index) + rest.slice(close + 1);
    }
    return !rest.replace(/\b(?:else|return)\b|[{};\s]/g, '');
}

module.exports = { handlerBodies, stripLogCalls, isOnlyLogging };
