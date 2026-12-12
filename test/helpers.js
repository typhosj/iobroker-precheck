'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadRepo } = require('../lib/repo.js');

const created = [];
process.on('exit', () => {
    for (const dir of created) {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

/**
 * Writes a file map into a new temporary directory. Objects are written as JSON.
 *
 * @param {Record<string, string | Buffer | object>} files
 * @returns {string} the directory
 */
function writeFiles(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'precheck-'));
    created.push(dir);
    for (const [rel, content] of Object.entries(files)) {
        const target = path.join(dir, rel);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        const data =
            Buffer.isBuffer(content) || typeof content === 'string' ? content : JSON.stringify(content, null, 4);
        fs.writeFileSync(target, data);
    }
    return dir;
}

function makeRepo(files) {
    return loadRepo(writeFiles(files));
}

/**
 * A minimal valid adapter "demo". Entries of extra replace or add files.
 *
 * @param {Record<string, string | Buffer | object>} [extra]
 */
function adapter(extra = {}) {
    return {
        'package.json': {
            name: 'iobroker.demo',
            version: '0.1.0',
            main: 'main.js',
            author: 'Jane Doe <jane@example.com>',
            repository: { type: 'git', url: 'https://github.com/someone/ioBroker.demo.git' },
        },
        'io-package.json': {
            common: {
                name: 'demo',
                version: '0.1.0',
                icon: 'demo.png',
                titleLang: { en: 'Demo' },
                authors: ['Jane Doe <jane@example.com>'],
            },
            native: {},
            instanceObjects: [],
        },
        'main.js': "'use strict';\n",
        ...extra,
    };
}

/** Runs one rule on a file map and returns its findings. */
function check(rule, files) {
    return rule.check(makeRepo(files));
}

module.exports = { writeFiles, makeRepo, adapter, check };
