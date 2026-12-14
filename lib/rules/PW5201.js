'use strict';
const { germanWords, isGerman } = require('../german.js');

const LOG_CALL = /\blog\s*\.\s*(?:silly|debug|info|warn|error)\s*\(\s*$/;

module.exports = {
    code: 'PW5201',
    title: 'German text in a log message',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            // Known limit: only the 80 characters before the literal are searched for the log call,
            // and only the first string literal of a concatenation is checked.
            for (const s of scan.strings) {
                if (LOG_CALL.test(scan.code.slice(Math.max(0, s.index - 80), s.index)) && isGerman(s.value)) {
                    findings.push({
                        file,
                        line: s.line,
                        message: `Log message in German ("${s.value.slice(0, 60)}", words: ${germanWords(s.value).join(', ')}). Reviewers ask for English log messages only. Please write the message in English.`,
                    });
                }
            }
        }
        return findings;
    },
};
