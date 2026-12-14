'use strict';
const { lineOf } = require('../helpers.js');

const PREFIX = 'vis-2-widgets-';
// vis-1 finds its widget sets by the .html files directly in widgets/; an adapter with one
// serves vis-1 too and keeps its name.
const VIS1_WIDGET_SET = /^widgets\/[^/]+\.html$/i;
// a misspelt prefix: vis-2-widget-, vis2-widgets-, vis-2widgets- ...
const NEAR_PREFIX = /^vis-?2-?widgets?(?:-|$)/;

/**
 * Whether the adapter provides only vis-2 widgets: no process of its own, widget sets for
 * vis-2 and none for vis-1.
 *
 * @param {import('../repo.js').Repo} repo
 * @param {Record<string, unknown>} common
 */
function onlyVis2Widgets(repo, common) {
    const widgets = common.visWidgets;
    return (
        common.onlyWWW === true &&
        !!widgets &&
        typeof widgets === 'object' &&
        Object.keys(widgets).length > 0 &&
        !repo.files.some(f => VIS1_WIDGET_SET.test(f))
    );
}

module.exports = {
    code: 'PW1012',
    title: 'vis-2 widget adapter not named vis-2-widgets-',
    supersededBy: [],
    check(repo) {
        const common = repo.ioPackageJson && repo.ioPackageJson.common;
        const name = repo.adapterName;
        if (!common || typeof common !== 'object' || !name || name.startsWith(PREFIX)) {
            return [];
        }
        let reason;
        if (NEAR_PREFIX.test(name)) {
            reason = `the name "${name}" does not start with "${PREFIX}"`;
        } else if (onlyVis2Widgets(repo, common)) {
            reason = `"${name}" provides only vis-2 widgets, but its name does not start with "${PREFIX}"`;
        } else {
            return [];
        }
        const text = repo.read('io-package.json') || '';
        return [
            {
                file: 'io-package.json',
                line: lineOf(text, '"name"', Math.max(0, text.indexOf('"common"'))),
                message: `${reason[0].toUpperCase()}${reason.slice(1)}. The maintainers of the ioBroker repository ask new widget adapters for vis-2 to be named "${PREFIX}<name>", and renaming later costs every user a migration: vis-2 stores the adapter name in each widget. An adapter already in the repository keeps its name.`,
            },
        ];
    },
};
