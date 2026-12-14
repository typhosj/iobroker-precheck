'use strict';
const { germanWords, isGerman } = require('../german.js');
const { closingIndex } = require('../source.js');
const { lineOf } = require('../helpers.js');

const TEXT_KEY = /(?:\b(?:name|desc|en)|(["'])(?:name|desc|en)\1)\s*:\s*$/;
const STATES_KEY = /(?:\bstates|(["'])states\1)\s*:\s*$/;
// Known limit: the quoted key form "states": { is not recognised here.
const STATES_OBJECT = /\bstates\s*:\s*\{/g;
const VALUE_BEFORE = /:\s*$/;
const asText = value => value.replace(/[:;]/g, ' ');

const message = text =>
    `Object text in German ("${text.slice(0, 60)}", words: ${germanWords(asText(text)).join(', ')}). Names, descriptions and state texts must be English or translated objects with an English entry. Please translate it.`;

/** German texts of an instanceObject: name and desc (string or .en), states values. */
function objectTexts(common) {
    const texts = [];
    for (const key of ['name', 'desc']) {
        const v = common[key];
        const text = typeof v === 'string' ? v : v && typeof v === 'object' ? v.en : undefined;
        if (typeof text === 'string') {
            texts.push(text);
        }
    }
    const states = common.states;
    if (typeof states === 'string') {
        texts.push(states);
    } else if (states && typeof states === 'object') {
        texts.push(...Object.values(states).filter(v => typeof v === 'string'));
    }
    return texts;
}

module.exports = {
    code: 'PW5202',
    title: 'German object name, description or state text',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            const inStates = [];
            for (const m of scan.code.matchAll(STATES_OBJECT)) {
                const open = m.index + m[0].length - 1;
                inStates.push([open, closingIndex(scan.bare, open)]);
            }
            for (const s of scan.strings) {
                const before = scan.code.slice(Math.max(0, s.index - 40), s.index);
                const keyed = TEXT_KEY.test(before) || STATES_KEY.test(before);
                const stateValue = VALUE_BEFORE.test(before) && inStates.some(([a, b]) => s.index > a && s.index < b);
                if ((keyed || stateValue) && isGerman(asText(s.value))) {
                    findings.push({ file, line: s.line, message: message(s.value) });
                }
            }
        }
        const io = repo.ioPackageJson;
        const text = repo.read('io-package.json') || '';
        if (io && Array.isArray(io.instanceObjects)) {
            const from = Math.max(0, text.indexOf('"instanceObjects"'));
            for (const o of io.instanceObjects) {
                if (!o || typeof o.common !== 'object' || !o.common) {
                    continue;
                }
                for (const t of objectTexts(o.common)) {
                    if (isGerman(asText(t))) {
                        // Known limit: lineOf finds the first occurrence of the text, which can be another object.
                        findings.push({
                            file: 'io-package.json',
                            line: lineOf(text, JSON.stringify(t), from),
                            message: message(t),
                        });
                    }
                }
            }
        }
        return findings;
    },
};
