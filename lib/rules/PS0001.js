'use strict';
const { germanWords, isGerman } = require('../german.js');
const { lineOf } = require('../helpers.js');

module.exports = {
    code: 'PS0001',
    title: 'German package.json description',
    supersededBy: [],
    check(repo) {
        const description = repo.packageJson && repo.packageJson.description;
        if (typeof description !== 'string' || !isGerman(description)) {
            return [];
        }
        return [
            {
                file: 'package.json',
                line: lineOf(repo.read('package.json') || '', '"description"'),
                message: `The package.json description is German (words: ${germanWords(description).join(', ')}). npm and the ioBroker admin show it to every user. Please write it in English.`,
            },
        ];
    },
};
