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
        const visit = (node, key) => {
            if (Array.isArray(node)) {
                for (const child of node) {
                    visit(child, key);
                }
                return;
            }
            if (!node || typeof node !== 'object') {
                return;
            }
            const attr = typeof node.attr === 'string' ? node.attr : key;
            if (node.type === 'number' && typeof attr === 'string' && INTERVAL_NAME.test(attr)) {
                out.push({ file, attr, item: node, line: findLine(text, attr) });
            }
            for (const [k, v] of Object.entries(node)) {
                visit(v, k);
            }
        };
        visit(json, null);
    }
    return out;
}

/**
 * Line of the attribute as key, else of its first quoted occurrence (attr value in tables).
 *
 * @param {string} text
 * @param {string} attr
 */
function findLine(text, attr) {
    const asKey = new RegExp(`["']?${escapeRegExp(attr)}["']?\\s*:`).exec(text);
    if (asKey) {
        return lineAt(text, asKey.index);
    }
    const quoted = new RegExp(`["']${escapeRegExp(attr)}["']`).exec(text);
    return quoted ? lineAt(text, quoted.index) : undefined;
}

module.exports = { intervalFields };
