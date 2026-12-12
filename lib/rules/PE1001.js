'use strict';
const crypto = require('node:crypto');
const { iconFiles } = require('../helpers.js');

// SHA-256 of icons that templates ship:
// - adapter-creator.png of @iobroker/create-adapter 1.20.0 to 3.1.5, identical to
//   admin/template.png of ioBroker/ioBroker.template and ioBroker/ioBroker.example
// - icon.png of ioBroker/ioBroker.template and ioBroker/ioBroker.example
// Checked 2026-12-12.
const TEMPLATE_ICON_HASHES = new Set([
    '840416662840195f94ae02a07eea2673505315e4c1b181de457eb5396e1ca441',
    '8cb0dbf45c6da4609051df1a1d572fe46bd3f8a411462b306a6e6286a73c588f',
]);

module.exports = {
    code: 'PE1001',
    title: 'Default template icon',
    supersededBy: [],
    TEMPLATE_ICON_HASHES,
    check(repo) {
        const findings = [];
        for (const file of iconFiles(repo)) {
            // iconFiles returns existing files only
            const data = /** @type {Buffer} */ (repo.readBuffer(file));
            const hash = crypto.createHash('sha256').update(data).digest('hex');
            if (TEMPLATE_ICON_HASHES.has(hash)) {
                findings.push({
                    file,
                    message: `${file} is the unchanged template icon. Please replace it by an icon specific to this adapter.`,
                });
            }
        }
        return findings;
    },
};
