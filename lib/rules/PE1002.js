'use strict';
const path = require('node:path');
const { iconFiles } = require('../helpers.js');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const EXPECTED = { '.png': 'png', '.jpg': 'jpg', '.jpeg': 'jpg', '.svg': 'svg' };
const NAMES = { png: 'PNG', jpg: 'JPEG', svg: 'SVG' };

/**
 * Text of a buffer: UTF-16 when it starts with a BOM, else UTF-8.
 *
 * @param {Buffer} buf
 */
function decodeText(buf) {
    if (buf[0] === 0xff && buf[1] === 0xfe) {
        return buf.subarray(2).toString('utf16le');
    }
    if (buf[0] === 0xfe && buf[1] === 0xff) {
        const body = buf.subarray(2, 2 + ((buf.length - 2) & ~1));
        return Buffer.from(body).swap16().toString('utf16le');
    }
    return buf.toString('utf8');
}

/** @param {Buffer} buf */
function detect(buf) {
    if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
        return 'png';
    }
    if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
        return 'jpg';
    }
    if (/<svg[\s>]/i.test(decodeText(buf))) {
        return 'svg';
    }
    return 'unknown';
}

module.exports = {
    code: 'PE1002',
    title: 'Icon content does not match its extension',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of iconFiles(repo)) {
            const ext = path.posix.extname(file).toLowerCase();
            const expected = EXPECTED[ext];
            if (!expected) {
                continue;
            }
            const actual = detect(/** @type {Buffer} */ (repo.readBuffer(file)));
            if (actual === expected) {
                continue;
            }
            findings.push({
                file,
                message:
                    actual === 'unknown'
                        ? `${file} has the extension ${ext} but is not a valid ${NAMES[expected]} file. Please fix or replace the icon.`
                        : `${file} has the extension ${ext} but contains ${NAMES[actual]} data. Please convert the file or rename it to match its content and update io-package.json.`,
            });
        }
        return findings;
    },
};
