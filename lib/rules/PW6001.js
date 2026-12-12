'use strict';
const { lineAt } = require('../source.js');
const { githubOwner } = require('../helpers.js');
const { findInstallInstruction } = require('../install-patterns.js');

const SECONDARY_DOC = /^README[-.][^/]+\.md$|^docs\/.+\.md$/i;

module.exports = {
    code: 'PW6001',
    title: 'Install instructions in secondary documentation',
    supersededBy: [],
    check(repo) {
        const owner = githubOwner(repo);
        const findings = [];
        for (const file of repo.files) {
            if (!SECONDARY_DOC.test(file)) {
                continue;
            }
            const text = repo.read(file);
            if (text === null) {
                continue;
            }
            const index = findInstallInstruction(text, owner, repo.adapterName);
            if (index >= 0) {
                findings.push({
                    file,
                    line: lineAt(text, index),
                    message: `${file} tells users to install the adapter from GitHub or with npm commands, which RepoChecker reports as E6012/E6013 in README.md. Please remove these instructions; users install adapters through the ioBroker admin.`,
                });
            }
        }
        return findings;
    },
};
