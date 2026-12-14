'use strict';

const { lineAt } = require('./source.js');

// Copied from @iobroker/repochecker 5.24.4 (commit b2929d4), lib/config.js allowedLanguages.
// Guarded by test/upstream.test.js.
const LANGUAGES = ['en', 'de', 'ru', 'pt', 'nl', 'fr', 'it', 'es', 'pl', 'uk', 'zh-cn'];

/**
 * Repository paths of the icons named in io-package.json that exist: common.icon (below admin/)
 * and the local part of common.extIcon.
 *
 * @param {import('./repo.js').Repo} repo
 * @returns {string[]}
 */
function iconFiles(repo) {
    const common = repo.ioPackageJson && repo.ioPackageJson.common;
    if (!common) {
        return [];
    }
    const out = [];
    if (typeof common.icon === 'string' && common.icon) {
        out.push(`admin/${common.icon.replace(/^\.?\//, '')}`);
    }
    if (typeof common.extIcon === 'string') {
        const m = /\/(admin\/[^?#]+)$/.exec(common.extIcon);
        if (m) {
            out.push(m[1]);
        }
    }
    return [...new Set(out)].filter(f => repo.has(f));
}

/** @param {string} text */
function escapeRegExp(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * GitHub owner from package.json "repository", '' when unknown.
 *
 * @param {import('./repo.js').Repo} repo
 */
function githubOwner(repo) {
    const r = repo.packageJson && repo.packageJson.repository;
    const url = typeof r === 'string' ? r : r && typeof r.url === 'string' ? r.url : '';
    const m =
        /github\.com[/:]([^/\s]+)\//.exec(url) || /^github:([^/\s]+)\//.exec(url) || /^([^/:\s]+)\/[^/\s]+$/.exec(url);
    return m ? m[1] : '';
}

/**
 * Line of the first occurrence of needle at or after from, undefined when missing.
 *
 * @param {string} text
 * @param {string} needle
 * @param {number} [from]
 * @returns {number | undefined}
 */
function lineOf(text, needle, from = 0) {
    const index = text.indexOf(needle, from);
    return index < 0 ? undefined : lineAt(text, index);
}

module.exports = { LANGUAGES, iconFiles, escapeRegExp, githubOwner, lineOf };
