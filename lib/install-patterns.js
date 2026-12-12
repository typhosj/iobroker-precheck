'use strict';
// Copied from @iobroker/repochecker 5.24.4 (commit b2929d4), lib/M6000_Readme.js:
// stripMarkdownInlineFormatting() and the regular expressions of the README checks E6012 and
// E6013. Guarded by test/upstream.test.js; when it fails, copy again and update the hashes there.

/** @param {string} text */
function stripMarkdownInlineFormatting(text) {
    // Remove fenced code block delimiter lines (``` and ```lang) but KEEP the
    // enclosed content so shell install commands remain scannable.
    text = text.replace(/^[ \t]*```[^\n]*$/gm, '');
    // Remove inline code backticks but keep the content
    text = text.replace(/`/g, '');
    // Expand links [text](url) -> "text url" (preserve both visible text and URL for checks)
    text = text.replace(/\[([^\]]*)\]\(([^)]*)\)/g, '$1 $2');
    // Remove bold+italic (***) and bold (**) markers
    text = text.replace(/\*{2,3}/g, '');
    // Remove bold+italic (___) and bold (__) markers
    text = text.replace(/_{2,3}/g, '');
    return text;
}

/** @param {string} text */
function escape(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The E6012 and E6013 patterns. An unknown owner gives '' like in RepoChecker, which then
 * matches the adapter repository of any owner.
 *
 * @param {string} owner
 * @param {string} adapterName
 */
function installPatterns(owner, adapterName) {
    const ownerAdapterPattern = `${escape(owner)}\\/iobroker\\.${escape(adapterName || 'unknown')}`;
    return [
        // E6012
        /(?:^|\n)[^\n]*(?:npm\s+install|npm\s+i)\s+iobroker\.[^\s\n]*/i,
        /(?:^|\n)[^\n]*cd\s+\/opt\/iobroker/i,
        // E6013
        new RegExp(
            `(?:^|\\n)[^\\n]*(?:iobroker|iob)\\s+url\\s+(?:https?:\\/\\/github\\.com\\/)?${ownerAdapterPattern}`,
            'i',
        ),
        new RegExp(`install\\s+from\\s+custom\\s+url`, 'i'),
        new RegExp(`installation\\s+via\\s+github`, 'i'),
        new RegExp(`(?:^|\\n)[^\\n]*(?:iobroker|iob)\\s+npm\\s+install\\s+${ownerAdapterPattern}`, 'i'),
        new RegExp(`(?:^|\\n)[^\\n]*npm\\s+(?:install|i)\\s+${ownerAdapterPattern}`, 'i'),
        /(?:^|\n)[^\n]*iobroker\s+url\s+https:\/\/(\w+\.)?github\.com\//i,
        /install\s+the\s+adapter\s+via\s+iobroker\s+admin\s+as\s+a\s+zip\s+file/i,
        /install\s+from\s+own\s+url/i,
        /install\s+from\s+(?:[^\n]*\s)?https?:\/\/github\.com\//i,
    ];
}

/**
 * Position of the first install instruction, -1 when none. Stripping keeps every line break, so
 * the position gives the right line number in the original text.
 *
 * @param {string} text Markdown
 * @param {string} owner
 * @param {string} adapterName
 */
function findInstallInstruction(text, owner, adapterName) {
    const stripped = stripMarkdownInlineFormatting(text);
    let best = -1;
    for (const pattern of installPatterns(owner, adapterName)) {
        const m = pattern.exec(stripped);
        if (!m) {
            continue;
        }
        const index = m.index + (stripped[m.index] === '\n' ? 1 : 0);
        best = best < 0 ? index : Math.min(best, index);
    }
    return best < 0 ? -1 : lineIndexInOriginal(text, stripped, best);
}

/**
 * Maps a position in the stripped text to the start of the same line in the original text.
 *
 * @param {string} original
 * @param {string} stripped
 * @param {number} index
 */
function lineIndexInOriginal(original, stripped, index) {
    let line = 0;
    for (let k = 0; k < index; k++) {
        if (stripped[k] === '\n') {
            line++;
        }
    }
    let pos = 0;
    for (let n = 0; n < line; n++) {
        pos = original.indexOf('\n', pos) + 1;
    }
    return pos;
}

module.exports = { stripMarkdownInlineFormatting, findInstallInstruction };
