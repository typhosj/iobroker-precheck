'use strict';
const { LANGUAGES, lineOf } = require('../helpers.js');
const { closingIndex, topLevel, lineAt } = require('../source.js');

const LANGUAGE = new Set(LANGUAGES);
// cheap filter: the first key after "{" must be a language
const FIRST_KEY = new RegExp(`^\\s*(["'\`]?)(?:${LANGUAGES.join('|')})\\1\\s*:`);
const ENTRY = /^(\s*)(?:(["'`])([^"'`]*)\2|([A-Za-z_$][\w$]*))\s*:\s*/;

/**
 * Whether bare[from, to) is exactly one string or template literal. Template placeholders are
 * code in "bare"; a nested template literal inside one is not recognised (no finding).
 *
 * @param {string} bare
 * @param {number} from
 * @param {number} to
 */
function isLiteral(bare, from, to) {
    const q = bare[from];
    if (to - from < 2 || !`'"\``.includes(q) || bare[to - 1] !== q) {
        return false;
    }
    const inner = bare.slice(from + 1, to - 1);
    return q === '`' ? !inner.includes('`') : !inner.trim();
}

/**
 * The languages of the object literal at open when it is a translated text: only language keys,
 * en among them, every value a string or template literal, no spread. null otherwise.
 *
 * @param {ReturnType<typeof import('../source.js').tokenize>} scan
 * @param {number} open
 * @returns {Set<string> | null}
 */
function translatedText(scan, open) {
    const close = closingIndex(scan.bare, open);
    if (close < 0) {
        return null;
    }
    // both have one character per position: commas in "bare" are real separators
    const flatCode = topLevel(scan.code, scan.bare, open, close);
    const flatBare = topLevel(scan.bare, scan.bare, open, close);
    const keys = new Set();
    let start = 0;
    for (let i = 0; i <= flatBare.length; i++) {
        if (i < flatBare.length && flatBare[i] !== ',') {
            continue;
        }
        const entry = flatCode.slice(start, i);
        if (entry.trim()) {
            const m = ENTRY.exec(entry);
            const key = m ? (m[3] ?? m[4]) : '';
            if (!m || !LANGUAGE.has(key)) {
                return null; // another key, a spread, a method or a type literal ("en: string; de: …")
            }
            const from = open + 1 + start + m[0].length;
            let to = open + 1 + i;
            while (to > from && /\s/.test(scan.bare[to - 1])) {
                to--;
            }
            if (!isLiteral(scan.bare, from, to)) {
                return null;
            }
            keys.add(key);
        }
        start = i + 1;
    }
    return keys.has('en') ? keys : null;
}

/** In LANGUAGES order: the languages missing in any of the given sets. */
const missingOf = sets => LANGUAGES.filter(l => sets.some(s => !s.has(l)));

const message = (count, missing) =>
    `${count === 1 ? 'A translated text here lacks' : `${count} translated texts here lack`} ${missing.join(', ')}. The object check of the ioBroker repository reports object names and descriptions without all 11 languages as error E6001, and admin texts should be English only or fully translated. Please add the missing languages, for example with https://translator-ui.iobroker.in/ or the I18n helper of @iobroker/adapter-core.`;

/** Languages of an instanceObjects name or desc when it is a translation object with en. */
function ioTranslation(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
        return null;
    }
    const keys = Object.keys(value);
    return keys.includes('en') && keys.every(k => LANGUAGE.has(k)) ? new Set(keys) : null;
}

module.exports = {
    code: 'PW5204',
    title: 'Translated text without all 11 languages',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            const incomplete = [];
            let first = -1;
            for (let open = scan.bare.indexOf('{'); open >= 0; open = scan.bare.indexOf('{', open + 1)) {
                if (!FIRST_KEY.test(scan.code.slice(open + 1, open + 40))) {
                    continue;
                }
                const keys = translatedText(scan, open);
                if (keys && keys.size < LANGUAGES.length) {
                    incomplete.push(keys);
                    first = first < 0 ? open : first;
                }
            }
            if (incomplete.length) {
                findings.push({
                    file,
                    line: lineAt(scan.bare, first),
                    message: message(incomplete.length, missingOf(incomplete)),
                });
            }
        }
        const io = repo.ioPackageJson;
        if (io && Array.isArray(io.instanceObjects)) {
            const text = repo.read('io-package.json') || '';
            const from = Math.max(0, text.indexOf('"instanceObjects"'));
            const incomplete = [];
            let firstId;
            for (const o of io.instanceObjects) {
                const common = o && typeof o === 'object' ? o.common : null;
                if (!common || typeof common !== 'object') {
                    continue;
                }
                for (const keys of [ioTranslation(common.name), ioTranslation(common.desc)]) {
                    if (keys && keys.size < LANGUAGES.length) {
                        incomplete.push(keys);
                        firstId = firstId === undefined ? o._id : firstId;
                    }
                }
            }
            if (incomplete.length) {
                const line =
                    typeof firstId === 'string'
                        ? lineOf(text, JSON.stringify(firstId), from)
                        : lineOf(text, '"instanceObjects"');
                findings.push({
                    file: 'io-package.json',
                    line,
                    message: message(incomplete.length, missingOf(incomplete)),
                });
            }
        }
        return findings;
    },
};
