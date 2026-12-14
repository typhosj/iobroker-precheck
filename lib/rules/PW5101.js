'use strict';
const { lineAt } = require('../source.js');

const SUBSCRIBE = /\bsubscribe(?:Foreign)?States(?:Async)?\s*\(/;
const WRITE_TRUE = /\bwrite\s*:\s*true\b/g;

module.exports = {
    code: 'PW5101',
    title: 'Writable states, but no state subscription',
    supersededBy: [],
    check(repo) {
        const common = repo.ioPackageJson && repo.ioPackageJson.common;
        // no adapter process: nothing could subscribe, the states are written by admin or widgets
        if (common && (common.onlyWWW === true || common.mode === 'none')) {
            return [];
        }
        const places = [];
        let first = null;
        const objects =
            repo.ioPackageJson && Array.isArray(repo.ioPackageJson.instanceObjects)
                ? repo.ioPackageJson.instanceObjects
                : [];
        for (const o of objects) {
            if (o && (o.type === undefined || o.type === 'state') && o.common && o.common.write === true) {
                places.push(`instanceObjects: ${typeof o._id === 'string' ? o._id : '(no _id)'}`);
                first = first || { file: 'io-package.json' };
            }
        }
        let subscribed = false;
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            if (SUBSCRIBE.test(scan.bare)) {
                subscribed = true;
            }
            for (const m of scan.bare.matchAll(WRITE_TRUE)) {
                const line = lineAt(scan.bare, m.index);
                places.push(`${file}:${line}`);
                first = first || { file, line };
            }
        }
        if (subscribed || !places.length) {
            return [];
        }
        const shown = places.slice(0, 3).join(', ') + (places.length > 3 ? ` and ${places.length - 3} more` : '');
        return [
            {
                ...first,
                message: `Writable states found (${shown}), but no subscribeStates() call. Changes made by users never reach onStateChange. Please subscribe to the writable states or set write: false.`,
            },
        ];
    },
};
