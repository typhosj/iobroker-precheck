'use strict';
const { germanWords } = require('../german.js');
const { lineOf } = require('../helpers.js');

const split = key => key.replace(/([a-zäöüß\d])([A-ZÄÖÜ])/g, '$1 $2').replace(/[_.-]+/g, ' ');

module.exports = {
    code: 'PW1101',
    title: 'German words in native keys',
    supersededBy: [],
    check(repo) {
        const native = repo.ioPackageJson && repo.ioPackageJson.native;
        if (!native || typeof native !== 'object' || Array.isArray(native)) {
            return [];
        }
        const text = repo.read('io-package.json') || '';
        const from = Math.max(0, text.indexOf('"native"'));
        const findings = [];
        for (const key of Object.keys(native)) {
            const words = germanWords(split(key), 1);
            if (words.length) {
                // Known limit: lineOf finds the first occurrence of the key, which can be a nested one.
                findings.push({
                    file: 'io-package.json',
                    line: lineOf(text, JSON.stringify(key), from),
                    message: `The native key "${key}" contains German words (${words.join(', ')}). Configuration keys are part of the code and should be English. Please rename it, with a migration for existing instances.`,
                });
            }
        }
        return findings;
    },
};
