'use strict';
const { tableColumns } = require('../jsonconfig.js');

// The names RepoChecker W1074 takes for secrets among the top-level native keys, here also in
// the plural, as table names often are ("apiKeys", "tokens").
const SECRET_NAME =
    /^(?:.*api.?key|.*credential|pass|.*passwd|.*password|.*passwort|.*pin|private.*|psk|pwd|.*secret|.*token)s?$/i;
// A column with such a name holds a secret only if its table or its own caption says so.
const GENERIC_NAME = /^(?:key|value)$/i;
const SECRET_CAPTION = /api.?key|credential|encryption|passw|secret|token/i;

/**
 * Whether the column holds a secret: a password field, a column the table encrypts itself, or a
 * text column whose name (or, for a generic name, the table's name or the column's caption)
 * names a secret.
 *
 * @param {{table: string, tableItem: import('../jsonconfig.js').Item, attr: string, item: import('../jsonconfig.js').Item}} column
 */
function isSecret({ table, tableItem, attr, item }) {
    if (encryptedAttributes(tableItem).includes(attr) || item.type === 'password') {
        return true;
    }
    // Only strings are encrypted: js-controller leaves a number or a boolean as it is.
    if (item.type !== undefined && item.type !== 'text') {
        return false;
    }
    if (SECRET_NAME.test(attr)) {
        return true;
    }
    const caption = JSON.stringify([item.label, item.title, item.help]);
    return GENERIC_NAME.test(attr) && (SECRET_NAME.test(table) || SECRET_CAPTION.test(caption));
}

/** @param {import('../jsonconfig.js').Item} tableItem */
function encryptedAttributes(tableItem) {
    return Array.isArray(tableItem.encryptedAttributes) ? tableItem.encryptedAttributes : [];
}

module.exports = {
    code: 'PW5503',
    title: 'Secret table column not in encryptedNative',
    supersededBy: [],
    check(repo) {
        const io = repo.ioPackageJson;
        const encrypted = io && Array.isArray(io.encryptedNative) ? io.encryptedNative : [];
        const findings = [];
        const seen = new Set();
        for (const column of tableColumns(repo)) {
            const path = `${column.table}.${column.attr}`;
            if (seen.has(path) || encrypted.includes(path) || !isSecret(column)) {
                continue;
            }
            seen.add(path);
            let message = `Column "${column.attr}" of table "${column.table}" holds a secret, but "${path}" is not in encryptedNative of io-package.json, so it is stored as plain text. Please add "${path}" to encryptedNative and protectedNative; js-controller 7.2.4 or newer decrypts it in every row on start.`;
            if (encrypted.includes(column.table)) {
                message += ` Listing "${column.table}" itself encrypts only rows that are strings, not a column of rows that are objects.`;
            }
            if (encryptedAttributes(column.tableItem).includes(column.attr)) {
                message +=
                    ' The jsonConfig option encryptedAttributes is deprecated; the reviewers ask for encryptedNative instead.';
            }
            findings.push({ file: column.file, line: column.line, message });
        }
        return findings;
    },
};
