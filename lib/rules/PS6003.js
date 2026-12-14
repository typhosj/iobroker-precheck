'use strict';

// Known limit: lines inside fenced code blocks count as headings.
const HEADING = /^(#{2,3})\s+(.*)$/;
const DEV = /^(?:development|build|entwicklung|contributing)\b/i;

module.exports = {
    code: 'PS6003',
    title: 'Development instructions in the README',
    supersededBy: [],
    check(repo) {
        const text = repo.read('README.md');
        if (!text) {
            return [];
        }
        const lines = text.split(/\r?\n/);
        const findings = [];
        lines.forEach((line, i) => {
            const h = HEADING.exec(line);
            if (!h || !DEV.test(h[2].replace(/[*_`]/g, '').trim())) {
                return;
            }
            const level = h[1].length;
            let end = i + 1;
            while (end < lines.length) {
                const next = /^(#{1,6})\s/.exec(lines[end]);
                if (next && next[1].length <= level) {
                    break;
                }
                end++;
            }
            if (lines.slice(i + 1, end).some(l => /\bnpm run\b/.test(l))) {
                findings.push({
                    file: 'README.md',
                    line: i + 1,
                    message: `The README section "${h[2].trim()}" explains how to build the adapter. The README is shown to users in the admin. Please move developer instructions to a file such as DEVELOPMENT.md.`,
                });
            }
        });
        return findings;
    },
};
