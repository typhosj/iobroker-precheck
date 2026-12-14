'use strict';
// getMinimumNodeJsVersion comes from an internal path of RepoChecker, guarded by
// test/upstream.test.js: the same reading of the range as its own engines check. Required lazily,
// so that a moved file fails this rule (PE9999) and not the whole CLI.

// RepoChecker's requiredNodeVersion in lib/M0000_PackageJson.js, guarded by test/upstream.test.js.
const REQUIRED_MAJOR = 22;

module.exports = {
    code: 'PW0002',
    title: 'Node.js minimum of a widget adapter below 22',
    supersededBy: [],
    check(repo) {
        const common = repo.ioPackageJson && repo.ioPackageJson.common;
        const engines = repo.packageJson && repo.packageJson.engines;
        // RepoChecker checks engines itself unless common.onlyWWW is set
        if (!common || !common.onlyWWW || !engines || typeof engines.node !== 'string') {
            return [];
        }
        const { getMinimumNodeJsVersion } = require('@iobroker/repochecker/lib/common.js');
        const minimum = getMinimumNodeJsVersion(engines.node);
        if (!minimum || Number(minimum.split('.')[0]) >= REQUIRED_MAJOR) {
            return [];
        }
        return [
            {
                file: 'package.json',
                message: `engines.node "${engines.node}" allows Node.js ${minimum}. RepoChecker skips this check for onlyWWW adapters, but reviewers ask for at least Node.js ${REQUIRED_MAJOR}. Please require ">=${REQUIRED_MAJOR}" or remove the engines clause, as widget code does not run in Node.js.`,
            },
        ];
    },
};
