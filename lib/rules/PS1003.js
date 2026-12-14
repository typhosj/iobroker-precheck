'use strict';
const { escapeRegExp } = require('../helpers.js');

/** text files that may show the icon: README logo, admin pages, UI code */
const TEXT_FILE = /\.(md|html?|json5?|[cm]?[jt]sx?|css|scss|vue)$/i;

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
        // the file name as a whole, e.g. in ![Logo](admin/demo.png) or src="demo.png"
        const mention = new RegExp(`(^|[^\\w.-])${escapeRegExp(unused.slice('admin/'.length))}(?![\\w.-])`);
        if (repo.files.some(f => TEXT_FILE.test(f) && mention.test(repo.read(f) || ''))) {
            return [];
        }
        return [
            {
                file: unused,
                message: `${unused} is not used: io-package.json names ${used} as icon and no other file refers to it. Please remove the unused file.`,
            },
        ];
    },
};
