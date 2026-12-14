'use strict';

const CHANGELOG = /^##\s+changelog\b/i;
const SECTION_END = /^#{1,2}\s/;
const ENTRY = /^###\s/;

module.exports = {
    code: 'PW6005',
    title: 'WORK IN PROGRESS is not the newest changelog entry',
    supersededBy: [],
    check(repo) {
        const text = repo.read('README.md');
        if (!text) {
            return [];
        }
        // HTML comments hold the template's placeholder; blank them but keep the line breaks
        const lines = text.replace(/<!--[\s\S]*?-->/g, c => c.replace(/[^\n]/g, ' ')).split(/\r?\n/);
        const start = lines.findIndex(l => CHANGELOG.test(l));
        if (start < 0) {
            return [];
        }
        let first = true;
        for (let i = start + 1; i < lines.length && !SECTION_END.test(lines[i]); i++) {
            if (!ENTRY.test(lines[i])) {
                continue;
            }
            if (!first && lines[i].includes('WORK IN PROGRESS')) {
                return [
                    {
                        file: 'README.md',
                        line: i + 1,
                        message:
                            'The "### **WORK IN PROGRESS**" heading is not the newest changelog entry. The release script turns that heading into the next version, so changes listed there end up below older versions. Please move it above the newest entry.',
                    },
                ];
            }
            first = false;
        }
        return [];
    },
};
