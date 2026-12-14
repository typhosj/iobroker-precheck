'use strict';
const { LANGUAGES, escapeRegExp } = require('../helpers.js');

const LANG = `(${LANGUAGES.map(escapeRegExp).join('|')})`;
const ROOT_README = new RegExp(`^README[-_.]${LANG}\\.md$`, 'i');
// only the README of a language folder: other files there (e.g. DEVELOPMENT.md) are not linked
const LANG_README = new RegExp(`^docs?/${LANG}/README\\.md$`, 'i');
const DOCS_MD = /^docs\/.+\.md$/i;

module.exports = {
    code: 'PW6004',
    title: 'Documentation outside doc/<lang>/ or missing in common.docs',
    supersededBy: [],
    check(repo) {
        const common = repo.ioPackageJson && repo.ioPackageJson.common;
        if (!common || typeof common !== 'object') {
            return [];
        }
        const docs = common.docs && typeof common.docs === 'object' && !Array.isArray(common.docs) ? common.docs : {};
        const findings = [];
        for (const file of repo.files) {
            const m = ROOT_README.exec(file);
            if (m) {
                findings.push({
                    file,
                    message: `${file} is a translated README in the repository root. ioBroker expects translated documentation in doc/<language>/. Please move it to doc/${m[1].toLowerCase()}/README.md and list it in common.docs of io-package.json.`,
                });
            }
        }
        const inDocs = repo.files.find(f => DOCS_MD.test(f));
        if (inDocs) {
            findings.push({
                file: inDocs,
                message:
                    'The documentation is in docs/, but ioBroker expects doc/ with one folder per language. Please rename docs/ to doc/.',
            });
        }
        const reported = new Set();
        for (const file of repo.files) {
            const m = LANG_README.exec(file);
            if (!m || reported.has(m[1]) || Object.prototype.hasOwnProperty.call(docs, m[1])) {
                continue;
            }
            reported.add(m[1]);
            findings.push({
                file,
                message: `common.docs in io-package.json has no "${m[1]}" entry, although ${file} documents the adapter in that language. Please add it, e.g. "docs": { "${m[1]}": "doc/${m[1]}/README.md" }, so the admin links it.`,
            });
        }
        return findings;
    },
};
