'use strict';
const { germanWords, isGerman } = require('../german.js');
const { lineOf } = require('../helpers.js');

const FILES = ['admin/i18n/en.json', 'admin/i18n/en/translations.json'];

module.exports = {
    code: 'PW5601',
    title: 'German text in the English translations',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of FILES) {
            const text = repo.read(file);
            let data;
            try {
                data = text === null ? null : JSON.parse(text);
            } catch {
                continue;
            }
            if (!data || typeof data !== 'object' || Array.isArray(data)) {
                continue;
            }
            for (const [key, value] of Object.entries(data)) {
                if (typeof value === 'string' && isGerman(value)) {
                    // Known limit: lineOf finds the first occurrence of the key.
                    findings.push({
                        file,
                        line: lineOf(text, JSON.stringify(key)),
                        message: `The English translation of "${key}" is German ("${value.slice(0, 60)}", words: ${germanWords(value).join(', ')}). Users of every other language fall back to English. Please translate it.`,
                    });
                }
            }
        }
        return findings;
    },
};
