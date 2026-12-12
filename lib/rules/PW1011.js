'use strict';

const simplify = text =>
    String(text)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');

module.exports = {
    code: 'PW1011',
    title: 'adminTab name does not contain the adapter name',
    supersededBy: [],
    check(repo) {
        const common = repo.ioPackageJson && repo.ioPackageJson.common;
        const tab = common && common.adminTab;
        if (!tab || typeof tab !== 'object') {
            return [];
        }
        const en = typeof tab.name === 'string' ? tab.name : tab.name && tab.name.en;
        if (typeof en !== 'string' || !en.trim()) {
            return []; // PW1010 reports the missing name
        }
        const title = common.titleLang && common.titleLang.en;
        if (
            simplify(en).includes(simplify(repo.adapterName)) ||
            (typeof title === 'string' && simplify(en) === simplify(title))
        ) {
            return [];
        }
        return [
            {
                file: 'io-package.json',
                message: `common.adminTab.name "${en}" does not contain the adapter name "${repo.adapterName}". Please use a tab name that shows which adapter the tab belongs to.`,
            },
        ];
    },
};
