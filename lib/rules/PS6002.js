'use strict';

const SKIPPED_SECTION = /changelog|license|older changes|sentry/i;
const BADGE = /^\s*!?\[!\[|^\s*!\[/;
const INTERNAL =
    /(?:^|\.)(?:github\.com|githubusercontent\.com|npmjs\.com|npmjs\.org|shields\.io|weblate\.iobroker\.net|iobroker\.net|nodei\.co|badge\.fury\.io)$/i;

module.exports = {
    code: 'PS6002',
    title: 'README too short or without a product link',
    supersededBy: [],
    check(repo) {
        const text = repo.read('README.md');
        if (!text) {
            return [];
        }
        const kept = [];
        let skip = false;
        for (const line of text.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
            if (/^##\s/.test(line)) {
                skip = SKIPPED_SECTION.test(line);
            }
            if (!skip && !/^#\s/.test(line) && !BADGE.test(line)) {
                kept.push(line);
            }
        }
        const body = kept.join('\n').trim();
        const findings = [];
        if (body.length < 400) {
            findings.push({
                file: 'README.md',
                message: `The README describes the adapter in ${body.length} characters (without badges, changelog and license), fewer than 400. Users decide from it whether the adapter fits. Please describe what it does, what it needs and how to configure it.`,
            });
        }
        const hosts = [...body.matchAll(/https?:\/\/([^/\s)>\]"'?#]+)/g)].map(m => m[1]);
        if (!hosts.some(h => !INTERNAL.test(h))) {
            findings.push({
                file: 'README.md',
                message:
                    'The README links no page outside GitHub, npm and ioBroker. Reviewers ask for a link to the device, manufacturer or service the adapter works with. Please add one.',
            });
        }
        return findings;
    },
};
