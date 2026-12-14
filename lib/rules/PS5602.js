'use strict';

const FILES = ['admin/i18n/en.json', 'admin/i18n/en/translations.json'];
const CORPUS = /^(?:admin|src-admin|src-widgets|widgets|www)\//;
const TEXT_FILE = /\.(?:[cm]?[jt]sx?|json5?|html?|vue)$/i;
const IN_I18N = /(^|\/)i18n\//;

module.exports = {
    code: 'PS5602',
    title: 'Unused translation keys',
    supersededBy: [],
    check(repo) {
        const file = FILES.find(f => repo.has(f));
        let data;
        try {
            data = file ? JSON.parse(repo.read(file) || '') : null;
        } catch {
            return [];
        }
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
            return [];
        }
        const corpus = repo.files
            .filter(
                f =>
                    f === 'io-package.json' ||
                    repo.sourceFiles.includes(f) ||
                    (CORPUS.test(f) && !IN_I18N.test(f) && TEXT_FILE.test(f)),
            )
            .map(f => repo.read(f) || '')
            .join('\n');
        // Known limit: any quoted occurrence anywhere counts as a use; keys used bare in HTML are missed.
        const unused = Object.keys(data).filter(
            k => !corpus.includes(JSON.stringify(k)) && !corpus.includes(`'${k}'`) && !corpus.includes(`\`${k}\``),
        );
        if (!unused.length) {
            return [];
        }
        const shown = unused
            .slice(0, 5)
            .map(k => JSON.stringify(k))
            .join(', ');
        return [
            {
                file,
                message: `${unused.length} ${unused.length === 1 ? 'key of' : 'keys of'} ${file} ${unused.length === 1 ? 'is' : 'are'} used nowhere: ${shown}${unused.length > 5 ? ', ...' : ''}. Unused keys still cost every translator time. Please remove ${unused.length === 1 ? 'it' : 'them'} from all language files.`,
            },
        ];
    },
};
