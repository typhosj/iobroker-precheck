'use strict';

// Known limit: lines inside fenced code blocks count as headings, and any github.com/<a>/<b> link
// (sponsors, organisations) counts as a product link.
const SKIPPED_SECTION = /changelog|license|older changes|sentry/i;
const BADGE = /^\s*!?\[!\[|^\s*!\[/;
const INTERNAL =
    /(?:^|\.)(?:github\.com|githubusercontent\.com|npmjs\.com|npmjs\.org|shields\.io|weblate\.iobroker\.net|iobroker\.net|nodei\.co|badge\.fury\.io)$/i;

/**
 * Whether a link is a GitHub repository outside ioBroker and its adapters, such as a product
 * that lives on GitHub (OpenEPaperLink).
 *
 * @param {string} host
 * @param {string} path
 */
function isProductRepo(host, path) {
    const [owner, name] = path.split(/[/?#]/).slice(1);
    return /^(?:www\.)?github\.com$/i.test(host) && !!name && !/^iobroker$/i.test(owner) && !/^iobroker\./i.test(name);
}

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
        const links = [...body.matchAll(/https?:\/\/([^/\s)>\]"'?#]+)([^\s)>\]"']*)/g)];
        if (!links.some(([, host, path]) => !INTERNAL.test(host) || isProductRepo(host, path))) {
            findings.push({
                file: 'README.md',
                message:
                    'The README links no page outside ioBroker, adapter repositories and npm. Reviewers ask for a link to the device, manufacturer or service the adapter works with. Please add one.',
            });
        }
        return findings;
    },
};
