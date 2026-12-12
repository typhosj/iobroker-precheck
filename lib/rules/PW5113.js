'use strict';
const { lineAt } = require('../source.js');
const { escapeRegExp } = require('../helpers.js');

const ADMIN_PAGE = /^admin\/.*\.(html?|js)$/i;
const NOT_ADMIN_PAGE = /(^|\/)(build|i18n|lib)\/|(^|\/)words\.js$|\.min\.js$/i;

const message = id =>
    `Hardcoded instance "${id}". The adapter can run as any instance: use this.namespace in the adapter, and the instance admin passes to the page in admin code.`;

module.exports = {
    code: 'PW5113',
    title: 'Hardcoded own instance',
    supersededBy: [],
    check(repo) {
        const name = repo.adapterName;
        if (!name) {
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
                if (own.test(s.value)) {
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
                findings.push({ file, line: lineAt(text, m.index), message: message(m[0].slice(1, -1)) });
            }
        }
        return findings;
    },
};
