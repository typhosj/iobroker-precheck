'use strict';
const JSON5 = require('json5');
const { lineAt } = require('./source.js');
const { escapeRegExp } = require('./helpers.js');

const FILES = ['admin/jsonConfig.json', 'admin/jsonConfig.json5', 'admin/jsonCustom.json', 'admin/jsonCustom.json5'];
const INTERVAL_NAME = /interval|timeout|poll|delay|refresh|period|cycle/i;

/**
 * Number items with an interval-like attribute name in the jsonConfig and jsonCustom files.
 * Known limit: files pulled in by jsonConfig includes are not read.
 *
 * @param {import('./repo.js').Repo} repo
 * @returns {{file: string, attr: string, item: any, line?: number}[]}
 */
function intervalFields(repo) {
    const out = [];
    for (const file of FILES) {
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
        const visit = (node, key, keyNth) => {
            if (Array.isArray(node)) {
                for (const child of node) {
                    visit(child, key, keyNth);
                }
                return;
            }
            if (!node || typeof node !== 'object') {
                return;
            }
            const byAttr = typeof node.attr === 'string';
            const attr = byAttr ? node.attr : key;
            const nth = byAttr ? count(attrCount, attr) : keyNth;
            if (node.type === 'number' && typeof attr === 'string' && INTERVAL_NAME.test(attr)) {
                out.push({ file, attr, item: node, line: findLine(text, attr, byAttr, nth) });
            }
            for (const [k, v] of Object.entries(node)) {
                visit(v, k, count(keyCount, k));
            }
        };
        visit(json, null, 0);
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

module.exports = { intervalFields };
