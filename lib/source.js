'use strict';

// Words after which a "/" starts a regular expression, not a division.
const REGEX_KEYWORDS = new Set([
    'return',
    'typeof',
    'case',
    'do',
    'else',
    'in',
    'of',
    'void',
    'yield',
    'await',
    'delete',
    'instanceof',
    'new',
    'throw',
]);

/**
 * Splits JavaScript/TypeScript source into code and string literals.
 *
 * Known limit: no full parser. A "/" after "}" or ")" counts as division, and JSX text is not
 * recognised. Both only affect which characters count as strings on that line.
 *
 * @param {string} text source code
 * @returns {{code: string, bare: string, strings: {value: string, line: number, index: number}[]}}
 */
function tokenize(text) {
    const code = text.split('');
    const bare = text.split('');
    /** @type {{value: string, line: number, index: number}[]} */
    const strings = [];
    /** open template expressions: the template they belong to and their brace depth */
    const stack = [];
    let i = 0;
    let line = 1;

    const blank = (arr, from, to) => {
        for (let k = from; k < to; k++) {
            if (arr[k] !== '\n') {
                arr[k] = ' ';
            }
        }
    };
    const countLines = (from, to) => {
        let n = 0;
        for (let k = from; k < to; k++) {
            if (text[k] === '\n') {
                n++;
            }
        }
        return n;
    };

    // Reads the literal part of a template from i (just after "`" or the closing "}" of a
    // placeholder) up to the closing "`" or the next "${".
    // A backslash before a line break continues the line: no character, but one more line.
    // Returns the length of such a continuation at i ("\\\n" or "\\\r\n"), 0 otherwise.
    const continuation = () => {
        if (text[i + 1] === '\n') {
            return 2;
        }
        return text[i + 1] === '\r' && text[i + 2] === '\n' ? 3 : 0;
    };

    const continueTemplate = tpl => {
        while (i < text.length) {
            const c = text[i];
            const skip = c === '\\' ? continuation() : 0;
            if (skip) {
                line++;
                blank(bare, i, i + skip);
                i += skip;
            } else if (c === '\\') {
                tpl.value += unescape(text[i + 1]);
                blank(bare, i, i + 2);
                i += 2;
            } else if (c === '`') {
                strings.push(tpl);
                i++;
                return;
            } else if (c === '$' && text[i + 1] === '{') {
                tpl.value += '${}';
                stack.push({ tpl, depth: 0 });
                i += 2;
                return;
            } else {
                if (c === '\n') {
                    line++;
                }
                tpl.value += c;
                blank(bare, i, i + 1);
                i++;
            }
        }
        // unterminated template: dropped, the file does not parse anyway
    };

    while (i < text.length) {
        const c = text[i];
        const next = text[i + 1];

        if (c === '\n') {
            line++;
            i++;
        } else if (c === '/' && next === '/') {
            const end = text.indexOf('\n', i);
            const stop = end < 0 ? text.length : end;
            blank(code, i, stop);
            blank(bare, i, stop);
            i = stop;
        } else if (c === '/' && next === '*') {
            const end = text.indexOf('*/', i + 2);
            const stop = end < 0 ? text.length : end + 2;
            line += countLines(i, stop);
            blank(code, i, stop);
            blank(bare, i, stop);
            i = stop;
        } else if (c === "'" || c === '"') {
            const start = i;
            const startLine = line;
            let value = '';
            i++;
            while (i < text.length && text[i] !== c && text[i] !== '\n') {
                const skip = text[i] === '\\' ? continuation() : 0;
                if (skip) {
                    line++;
                    i += skip;
                } else if (text[i] === '\\') {
                    value += unescape(text[i + 1]);
                    i += 2;
                } else {
                    value += text[i];
                    i++;
                }
            }
            strings.push({ value, line: startLine, index: start });
            blank(bare, start + 1, i);
            if (text[i] === c) {
                i++;
            }
        } else if (c === '`') {
            const tpl = { value: '', line, index: i };
            i++;
            continueTemplate(tpl);
        } else if (c === '{' && stack.length) {
            stack[stack.length - 1].depth++;
            i++;
        } else if (c === '}' && stack.length) {
            const top = stack[stack.length - 1];
            i++;
            if (top.depth === 0) {
                stack.pop();
                continueTemplate(top.tpl);
            } else {
                top.depth--;
            }
        } else if (c === '/' && regexAllowed(code, i)) {
            // skip a regular expression literal, including character classes and flags
            const start = i;
            let inClass = false;
            i++;
            while (i < text.length && text[i] !== '\n') {
                const r = text[i];
                if (r === '\\') {
                    if (text[i + 1] === '\n') {
                        break;
                    }
                    i += 2;
                    continue;
                }
                if (r === '[') {
                    inClass = true;
                } else if (r === ']') {
                    inClass = false;
                } else if (r === '/' && !inClass) {
                    break;
                }
                i++;
            }
            blank(bare, start + 1, i); // body of the expression
            // a "/" that is not a regular expression (JSX "</div>", "x! / 2") runs to the end of
            // the line: the line break is left for the main loop to count
            if (text[i] === '/') {
                i++;
                while (i < text.length && /[a-z]/i.test(text[i])) {
                    i++;
                }
            }
        } else {
            i++;
        }
    }
    return { code: code.join(''), bare: bare.join(''), strings };
}

function unescape(ch) {
    if (ch === 'n') {
        return '\n';
    }
    if (ch === 't') {
        return '\t';
    }
    if (ch === 'r') {
        return '\r';
    }
    return ch === undefined ? '' : ch;
}

/**
 * Decides whether a "/" at position i starts a regular expression, from the previous
 * significant character of the comment-free code.
 *
 * @param {string[]} code characters with comments blanked
 * @param {number} i position of the "/"
 */
function regexAllowed(code, i) {
    let k = i - 1;
    while (k >= 0 && /\s/.test(code[k])) {
        k--;
    }
    if (k < 0) {
        return true;
    }
    const ch = code[k];
    if (/[\w$]/.test(ch)) {
        let start = k;
        while (start > 0 && /[\w$]/.test(code[start - 1])) {
            start--;
        }
        return REGEX_KEYWORDS.has(code.slice(start, k + 1).join(''));
    }
    return !/[)\]}'"`]/.test(ch);
}

/**
 * Line number (1-based) of a character position.
 *
 * @param {string} text
 * @param {number} index
 */
function lineAt(text, index) {
    let line = 1;
    for (let k = 0; k < index && k < text.length; k++) {
        if (text[k] === '\n') {
            line++;
        }
    }
    return line;
}

const CLOSER = { '{': '}', '(': ')', '[': ']' };

/**
 * Index of the bracket that closes the one at open, in the bare text of tokenize (strings and
 * comments blanked). -1 when open is no opening bracket or it is not closed.
 *
 * @param {string} bare
 * @param {number} open
 */
function closingIndex(bare, open) {
    if (!Object.prototype.hasOwnProperty.call(CLOSER, bare[open])) {
        return -1;
    }
    const stack = [];
    for (let i = open; i < bare.length; i++) {
        const c = bare[i];
        if (Object.prototype.hasOwnProperty.call(CLOSER, c)) {
            stack.push(CLOSER[c]);
        } else if (c === '}' || c === ')' || c === ']') {
            if (stack.pop() !== c) {
                return -1;
            }
            if (!stack.length) {
                return i;
            }
        }
    }
    return -1;
}

/**
 * Index of the "{" that directly encloses index; -1 when the innermost open bracket is "(" or "["
 * or there is none.
 *
 * @param {string} bare
 * @param {number} index
 */
function enclosingBrace(bare, index) {
    let depth = 0;
    for (let i = index - 1; i >= 0; i--) {
        const c = bare[i];
        if (c === '}' || c === ')' || c === ']') {
            depth++;
        } else if (c === '{' || c === '(' || c === '[') {
            if (depth === 0) {
                return c === '{' ? i : -1;
            }
            depth--;
        }
    }
    return -1;
}

/**
 * The code between open and close (both exclusive) with the content of nested brackets blanked.
 *
 * @param {string} code
 * @param {string} bare
 * @param {number} open
 * @param {number} close
 */
function topLevel(code, bare, open, close) {
    let depth = 0;
    let out = '';
    for (let i = open + 1; i < close; i++) {
        const c = bare[i];
        if (c === '}' || c === ')' || c === ']') {
            depth--;
        }
        out += depth === 0 ? code[i] : code[i] === '\n' ? '\n' : ' ';
        if (c === '{' || c === '(' || c === '[') {
            depth++;
        }
    }
    return out;
}

module.exports = { tokenize, lineAt, closingIndex, enclosingBrace, topLevel };
