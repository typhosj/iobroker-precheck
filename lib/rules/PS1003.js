'use strict';

module.exports = {
    code: 'PS1003',
    title: 'Both PNG and SVG icon present',
    supersededBy: [],
    check(repo) {
        const common = repo.ioPackageJson && repo.ioPackageJson.common;
        const name = repo.adapterName;
        if (!common || typeof common.icon !== 'string' || !name) {
            return [];
        }
        const png = `admin/${name}.png`;
        const svg = `admin/${name}.svg`;
        const used = `admin/${common.icon.replace(/^\.?\//, '')}`;
        if (!repo.has(png) || !repo.has(svg) || (used !== png && used !== svg)) {
            return [];
        }
        const unused = used === png ? svg : png;
        return [
            {
                file: unused,
                message: `${unused} is not used, io-package.json names ${used} as icon. Please remove the unused file.`,
            },
        ];
    },
};
