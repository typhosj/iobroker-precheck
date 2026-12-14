'use strict';

/** Lowercase words only: e-mail addresses, parentheses and punctuation removed. */
const normalize = text =>
    String(text)
        .replace(/<[^>]*>/g, ' ')
        .replace(/\([^)]*\)/g, ' ')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();

function packageAuthor(packageJson) {
    const a = packageJson && packageJson.author;
    if (typeof a === 'string') {
        return a;
    }
    return a && typeof a.name === 'string' ? a.name : '';
}

function copyrightLines(text) {
    return text ? text.split(/\r?\n/).filter(l => /copyright\s*(\(c\)|©)/i.test(l)) : [];
}

function licenseSection(readme) {
    if (!readme) {
        return '';
    }
    const m = /^##\s+License\s*$/im.exec(readme);
    return m ? readme.slice(m.index) : '';
}

module.exports = {
    code: 'PW7001',
    title: 'Author name differs',
    supersededBy: [],
    check(repo) {
        const raw = packageAuthor(repo.packageJson);
        const author = normalize(raw);
        if (!author) {
            return [];
        }
        const contains = values => values.some(v => normalize(v).includes(author));
        const missing = [];

        const common = repo.ioPackageJson && repo.ioPackageJson.common;
        const authors =
            common && Array.isArray(common.authors)
                ? common.authors
                      .map(a => (typeof a === 'string' ? a : a && a.name))
                      .filter(a => typeof a === 'string' && a)
                : [];
        if (authors.length && !contains(authors)) {
            missing.push('io-package.json common.authors');
        }
        const license = copyrightLines(repo.read('LICENSE'));
        if (license.length && !contains(license)) {
            missing.push('LICENSE');
        }
        const readme = copyrightLines(licenseSection(repo.read('README.md')));
        if (readme.length && !contains(readme)) {
            missing.push('README.md license section');
        }
        if (!missing.length) {
            return [];
        }
        return [
            {
                file: 'package.json',
                message: `Author "${raw.replace(/\s*[<(].*$/, '').trim()}" from package.json is missing in ${missing.join(', ')}. Please use the same name everywhere.`,
            },
        ];
    },
};
