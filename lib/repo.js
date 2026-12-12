'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { tokenize } = require('./source.js');

/** directories never looked at, wherever they are */
const SKIPPED_DIRS = new Set(['node_modules', '.git']);
/** never adapter source, even below src/ or lib/ */
const NOT_SOURCE = /(^|\/)(build|test|\.dev-server|coverage)\/|\.test\.[cm]?[jt]sx?$|\.d\.ts$/;
const CODE_FILE = /\.[cm]?[jt]sx?$/;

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

    const read = rel => {
        if (!fileSet.has(rel)) {
            return null;
        }
        if (!texts.has(rel)) {
            texts.set(rel, fs.readFileSync(path.join(root, rel), 'utf8'));
        }
        return texts.get(rel);
    };
    const readBuffer = rel => (fileSet.has(rel) ? fs.readFileSync(path.join(root, rel)) : null);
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
 * in a git checkout, otherwise from a directory walk.
 *
 * @param {string} root
 */
function listFiles(root) {
    let files;
    try {
        const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
            cwd: root,
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
        });
        files = out.split('\0').filter(Boolean);
    } catch {
        files = walk(root, '');
    }
    return [...new Set(files)]
        .filter(f => !f.split('/').some(part => SKIPPED_DIRS.has(part)))
        .filter(f => fs.statSync(path.join(root, f), { throwIfNoEntry: false })?.isFile())
        .sort();
}

function walk(root, rel) {
    const out = [];
    for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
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
 * TypeScript adapter (src/ contains .ts): everything below src/. Otherwise main.js, the main
 * file of package.json and lib/. Admin sources (admin/src/, src-admin/) in both cases.
 *
 * @param {string[]} files
 * @param {any} packageJson
 */
function selectSourceFiles(files, packageJson) {
    const candidates = files.filter(f => CODE_FILE.test(f) && !NOT_SOURCE.test(f));
    const isTypeScript = candidates.some(f => f.startsWith('src/') && /\.tsx?$/.test(f));
    const main =
        packageJson && typeof packageJson.main === 'string' ? packageJson.main.replace(/^\.\//, '') : 'main.js';
    return candidates.filter(
        f =>
            f.startsWith('admin/src/') ||
            f.startsWith('src-admin/') ||
            (isTypeScript ? f.startsWith('src/') : f === main || f === 'main.js' || f.startsWith('lib/')),
    );
}

module.exports = { loadRepo };
