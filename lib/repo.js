'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { tokenize } = require('./source.js');

/** directories never looked at, wherever they are */
const SKIPPED_DIRS = new Set(['node_modules', '.git']);
/** never adapter source, even below src/ or lib/ */
const NOT_SOURCE = /(^|\/)(build|dist|test|\.dev-server|coverage)\/|\.test\.[cm]?[jt]sx?$|\.d\.[cm]?ts$/;
const CODE_FILE = /\.[cm]?[jt]sx?$/;
/** sources of the admin UI: browser code, not the adapter process */
const ADMIN_SOURCE = /^(?:admin\/src|src-admin)\//;

/**
 * A loaded adapter folder. files: relative paths with "/", sorted. packageJson, ioPackageJson:
 * parsed, null when missing or invalid. adapterName: lowercase, '' when unknown. sourceFiles: the
 * files the source rules scan.
 *
 * @typedef {{
 *     dir: string,
 *     files: string[],
 *     has: (rel: string) => boolean,
 *     read: (rel: string) => string | null,
 *     readBuffer: (rel: string) => Buffer | null,
 *     scan: (rel: string) => ReturnType<typeof tokenize> | null,
 *     packageJson: any,
 *     ioPackageJson: any,
 *     adapterName: string,
 *     sourceFiles: string[],
 * }} Repo
 */

/**
 * Reads an adapter folder.
 *
 * @param {string} dir
 * @returns {Repo}
 */
function loadRepo(dir) {
    const root = path.resolve(dir);
    const files = listFiles(root);
    const fileSet = new Set(files);
    const texts = new Map();
    const scans = new Map();

    // an unreadable file reads as missing, so no rule fails on it
    const readBuffer = rel => {
        if (!fileSet.has(rel)) {
            return null;
        }
        try {
            return fs.readFileSync(path.join(root, rel));
        } catch {
            return null;
        }
    };
    const read = rel => {
        if (!texts.has(rel)) {
            const data = readBuffer(rel);
            texts.set(rel, data === null ? null : data.toString('utf8'));
        }
        return texts.get(rel);
    };
    const scan = rel => {
        if (!scans.has(rel)) {
            const text = read(rel);
            scans.set(rel, text === null ? null : tokenize(text));
        }
        return scans.get(rel);
    };

    const packageJson = parseJson(read('package.json'));
    const ioPackageJson = parseJson(read('io-package.json'));
    return {
        dir: root,
        files,
        has: rel => fileSet.has(rel),
        read,
        readBuffer,
        scan,
        packageJson,
        ioPackageJson,
        adapterName: adapterNameOf(packageJson, ioPackageJson),
        sourceFiles: selectSourceFiles(files, packageJson),
    };
}

/**
 * Files of the folder: from git (tracked plus untracked, without ignored ones) when the folder is
 * in a git checkout, otherwise from a directory walk. Git listing nothing also means a walk: the
 * folder may sit, ignored, inside another checkout. Symbolic links are left out in both cases.
 *
 * @param {string} root
 */
function listFiles(root) {
    let files = [];
    try {
        const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
            cwd: root,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
            maxBuffer: Infinity,
        });
        files = out.split('\0').filter(Boolean);
    } catch {
        // no git or not a checkout: walk below
    }
    if (!files.length) {
        files = walk(root, '');
    }
    return [...new Set(files)]
        .filter(f => !f.split('/').some(part => SKIPPED_DIRS.has(part)))
        .filter(f => isPlainFile(path.join(root, f)))
        .sort();
}

function isPlainFile(file) {
    try {
        return fs.lstatSync(file).isFile();
    } catch {
        return false;
    }
}

function walk(root, rel) {
    const out = [];
    let entries;
    try {
        entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
    } catch {
        return out;
    }
    for (const entry of entries) {
        if (SKIPPED_DIRS.has(entry.name)) {
            continue;
        }
        const child = rel ? `${rel}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
            out.push(...walk(root, child));
        } else if (entry.isFile()) {
            out.push(child);
        }
    }
    return out;
}

function parseJson(text) {
    if (text === null) {
        return null;
    }
    try {
        const value = JSON.parse(text.replace(/^\uFEFF/, ''));
        return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    } catch {
        return null;
    }
}

function adapterNameOf(packageJson, ioPackageJson) {
    if (packageJson && typeof packageJson.name === 'string' && /^iobroker\./i.test(packageJson.name)) {
        return packageJson.name.slice('iobroker.'.length).toLowerCase();
    }
    if (ioPackageJson && ioPackageJson.common && typeof ioPackageJson.common.name === 'string') {
        return ioPackageJson.common.name.toLowerCase();
    }
    return '';
}

/**
 * TypeScript in src/: everything below src/. JavaScript backend (no TypeScript in src/, or the
 * main file of package.json is source, not build output): main.js, the main file and lib/. An
 * adapter can have both. Admin sources (admin/src/, src-admin/) always.
 *
 * @param {string[]} files
 * @param {any} packageJson
 */
function selectSourceFiles(files, packageJson) {
    const candidates = files.filter(f => CODE_FILE.test(f) && !NOT_SOURCE.test(f));
    const isTypeScript = candidates.some(f => f.startsWith('src/') && /\.[cm]?tsx?$/.test(f));
    const main =
        packageJson && typeof packageJson.main === 'string' ? packageJson.main.replace(/^\.\//, '') : 'main.js';
    // a main file that is source itself (not build output) means a JavaScript backend, even next
    // to TypeScript in src/, e.g. a React UI
    const jsBackend = !isTypeScript || candidates.includes(main);
    return candidates.filter(
        f =>
            ADMIN_SOURCE.test(f) ||
            (isTypeScript && f.startsWith('src/')) ||
            (jsBackend && (f === main || f === 'main.js' || f.startsWith('lib/'))),
    );
}

module.exports = { loadRepo, ADMIN_SOURCE };
