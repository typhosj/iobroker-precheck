'use strict';
const JSON5 = require('json5');
const { lineAt } = require('./source.js');
const { escapeRegExp } = require('./helpers.js');

const CONFIG_FILES = ['admin/jsonConfig.json', 'admin/jsonConfig.json5'];
const FILES = [...CONFIG_FILES, 'admin/jsonCustom.json', 'admin/jsonCustom.json5'];
const INTERVAL_NAME = /interval|timeout|poll|delay|refresh|period|cycle/i;

/**
 * Number items with an interval-like attribute name in the jsonConfig and jsonCustom files.
 *
 * @param {import('./repo.js').Repo} repo
 * @returns {{file: string, attr: string, item: any, line?: number}[]}
 */
function intervalFields(repo) {
    return items(repo, FILES).flatMap(({ file, attr, item, line }) =>
        item.type === 'number' && typeof attr === 'string' && INTERVAL_NAME.test(attr)
            ? [{ file, attr, item, line: line() }]
            : [],
    );
}

/**
 * Columns of the tables and accordions of the jsonConfig files: the rows of such a component are
 * objects in the native array named by the component, a column is one attribute of each row.
 * Known limit: a table inside a table row is not resolved.
 *
 * @param {import('./repo.js').Repo} repo
 * @returns {{file: string, table: string, tableItem: Item, attr: string, item: Item, line?: number}[]}
 */
function tableColumns(repo) {
    return items(repo, CONFIG_FILES).flatMap(({ file, table, attr, item, line }) =>
        table && typeof attr === 'string'
            ? [{ file, table: table.attr, tableItem: table.item, attr, item, line: line() }]
            : [],
    );
}

/** @typedef {Record<string, unknown>} Item an object of a jsonConfig file */

/**
 * Every object item of the given files, with the attribute it is stored under (its attr, else
 * its key), the table it is a column of, and a function for its line.
 * Known limit: files pulled in by jsonConfig includes are not read.
 *
 * @param {import('./repo.js').Repo} repo
 * @param {string[]} files
 * @returns {{file: string, attr: unknown, item: Item, table?: {attr: string, item: Item}, line: () => number | undefined}[]}
 */
function items(repo, files) {
    const out = [];
    for (const file of files) {
        const text = repo.read(file);
        if (text === null) {
            continue;
        }
        let json;
        try {
            json = JSON5.parse(text);
        } catch {
            continue;
        }
        // How often a key, and an attr value, has been seen so far in this file: the nth
        // occurrence in the tree is the nth match in the text.
        const keyCount = new Map();
        const attrCount = new Map();
        // table: the component whose items array holds this node; only the array's own entries
        // are its columns.
        const visit = (node, key, keyNth, table) => {
            if (Array.isArray(node)) {
                for (const child of node) {
                    visit(child, key, keyNth, table);
                }
                return;
            }
            if (!node || typeof node !== 'object') {
                return;
            }
            const byAttr = typeof node.attr === 'string';
            const attr = byAttr ? node.attr : key;
            const nth = byAttr ? count(attrCount, attr) : keyNth;
            out.push({ file, attr, item: node, table, line: () => findLine(text, attr, byAttr, nth) });
            const isTable =
                (node.type === 'table' || node.type === 'accordion') &&
                typeof attr === 'string' &&
                Array.isArray(node.items);
            for (const [k, v] of Object.entries(node)) {
                visit(v, k, count(keyCount, k), isTable && k === 'items' ? { attr, item: node } : undefined);
            }
        };
        visit(json, null, 0, undefined);
    }
    return out;
}

/** Increments the counter of name and returns the new value. */
function count(map, name) {
    const n = (map.get(name) || 0) + 1;
    map.set(name, n);
    return n;
}

/** Pattern of an object key, quoted or not, that is not the end of a longer name or of a text. */
function keyPattern(name) {
    const n = escapeRegExp(name);
    return `(?:"${n}"|'${n}'|(?<![\\w$"'])${n}(?![\\w$"']))\\s*:`;
}

/**
 * Line of the nth occurrence of the attribute in the form the item was found by: as object key,
 * or as value of an attr property (table columns).
 * Known limit: text in comments or labels that looks like such a key still counts.
 *
 * @param {string} text
 * @param {string} attr
 * @param {boolean} byAttr
 * @param {number} nth 1 for the first occurrence
 */
function findLine(text, attr, byAttr, nth) {
    const value = escapeRegExp(attr);
    const source = byAttr ? `${keyPattern('attr')}\\s*(?:"${value}"|'${value}')` : keyPattern(attr);
    const re = new RegExp(source, 'g');
    let m;
    for (let i = 1; (m = re.exec(text)); i++) {
        if (i === nth) {
            return lineAt(text, m.index);
        }
    }
    return undefined;
}

module.exports = { intervalFields, tableColumns };
