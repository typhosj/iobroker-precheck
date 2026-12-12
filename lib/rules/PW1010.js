'use strict';
const { LANGUAGES } = require('../helpers.js');

module.exports = {
    code: 'PW1010',
    title: 'adminTab name not translated',
    supersededBy: [],
    check(repo) {
        const tab = repo.ioPackageJson && repo.ioPackageJson.common && repo.ioPackageJson.common.adminTab;
        if (!tab || typeof tab !== 'object') {
            return [];
        }
        const name = tab.name;
        if (name && typeof name === 'object') {
            const missing = LANGUAGES.filter(l => typeof name[l] !== 'string' || !name[l].trim());
            return missing.length
                ? [
                      {
                          file: 'io-package.json',
                          message: `common.adminTab.name is missing translations for ${missing.join(', ')}. Please provide all 11 languages.`,
                      },
                  ]
                : [];
        }
        return [
            {
                file: 'io-package.json',
                message:
                    'common.adminTab.name is not translated. Please use an object with all 11 languages (en, de, ru, pt, nl, fr, it, es, pl, uk, zh-cn).',
            },
        ];
    },
};
