'use strict';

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

module.exports = { iconFiles };
