'use strict';
const { lineAt } = require('../source.js');
const { escapeRegExp } = require('../helpers.js');

const ADMIN_PAGE = /^admin\/.*\.(html?|js)$/i;
const NOT_ADMIN_PAGE = /(^|\/)(build|i18n|lib)\/|(^|\/)words\.js$|\.min\.js$/i;

// "x || 'demo.0'", "x ?? 'demo.0'" and their assignment forms ||= and ??=: a fallback when the
// real instance is missing, which works for every instance
const FALLBACK = /(?:\|\||\?\?)=?\s*$/;
/** Whether the literal at index is the right-hand side of || or ?? in text. */
const isFallback = (text, index) => FALLBACK.test(text.slice(Math.max(0, index - 200), index));

// "ns = 'demo.0'" where the same file sets ns from the URL elsewhere: the default after the URL
// parameter failed validation, which works for every instance. A declaration does not count.
const DECLARATION = /\b(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*$/;
const PLAIN_ASSIGN = /(?:^|[^\w$.])([A-Za-z_$][\w$]*)\s*=\s*$/;
const FROM_URL = /URLSearchParams|searchParams|location\.(?:search|hash)/;
/**
 * Whether the literal at index is assigned to a variable the text also reads from the URL.
 * Known limit: the URL source is matched per file, not per scope.
 */
function isUrlDefault(text, index) {
    const m = PLAIN_ASSIGN.exec(text.slice(Math.max(0, index - 80), index));
    if (!m) {
        return false;
    }
    const assigned = new RegExp(`(?:^|[^\\w$.])${escapeRegExp(m[1])}\\s*=(?!=)([^;\\n]*)`, 'g');
    for (const a of text.matchAll(assigned)) {
        if (FROM_URL.test(a[1])) {
            return true;
        }
    }
    return false;
}
const isExempt = (text, index) => {
    const before = text.slice(Math.max(0, index - 80), index);
    return isFallback(text, index) || (!DECLARATION.test(before) && isUrlDefault(text, index));
};

const message = id =>
    `Hardcoded instance "${id}". The adapter can run as any instance: use this.namespace in the adapter, and the instance admin passes to the page in admin code.`;

module.exports = {
    code: 'PW5113',
    title: 'Hardcoded own instance',
    supersededBy: [],
    check(repo) {
        const name = repo.adapterName;
        const common = repo.ioPackageJson && repo.ioPackageJson.common;
        // a singleton has only instance 0; singletonHost does not count, hosts may use other numbers
        if (!name || (common && common.singleton === true)) {
            return [];
        }
        const findings = [];
        const own = new RegExp(`^${escapeRegExp(name)}\\.0(?:\\.|$)`);
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            for (const s of scan.strings) {
                if (own.test(s.value) && !isExempt(scan.code, s.index)) {
                    findings.push({ file, line: s.line, message: message(s.value) });
                }
            }
        }
        // legacy admin pages (tab.html, tab.js) are not tokenized: search quoted ids in the text
        const quoted = new RegExp(`(["'\`])${escapeRegExp(name)}\\.0(?:\\.[^"'\`\\s]*)?\\1`, 'g');
        for (const file of repo.files) {
            if (!ADMIN_PAGE.test(file) || NOT_ADMIN_PAGE.test(file) || repo.sourceFiles.includes(file)) {
                continue;
            }
            const text = repo.read(file);
            if (text === null) {
                continue;
            }
            for (const m of text.matchAll(quoted)) {
                if (isExempt(text, m.index)) {
                    continue;
                }
                findings.push({ file, line: lineAt(text, m.index), message: message(m[0].slice(1, -1)) });
            }
        }
        return findings;
    },
};
