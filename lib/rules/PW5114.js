'use strict';
const { closingIndex, lineAt } = require('../source.js');
const { lineOf } = require('../helpers.js');
const { ADMIN_SOURCE } = require('../repo.js');

// js-controller 8 keeps a registry of the exclusive resources of all instances
// (doc/used-resources.md of ioBroker.js-controller). Without common.declareUsedResources it derives
// only native.port / native.bind itself; everything else the adapter registers with
// registerUsedResource(type, data), which the host refuses unless the flag is true.

/** a library that registers its server itself when the adapter declares its resources */
const SELF_REGISTERING = ['@iobroker/webserver'];

const SERVER =
    /\bcreateServer\s*\(|\bexpress\s*\(|\bfastify\s*\(|\bnew\s+(?:Koa|WebSocketServer|WebSocket\.Server|ws\.Server|(?:http|https|net)\.Server)\b/;
const LISTEN = /\.listen\s*\(/g;
const UDP_MODULE = /(?:require\s*\(\s*|\bfrom\s+)(["'])(?:node:)?dgram\1/;
const BIND = /\.bind\s*\(/g;
const SERIAL = /\bnew\s+(?:SerialPort|SerialPortStream)\s*\(/;
const MODULES = {
    bluetooth: ['noble', '@abandonware/noble', '@stoprocent/noble', 'node-ble'],
    usb: ['usb', 'node-hid'],
    gpio: ['onoff', 'rpio', 'pigpio', 'node-libgpiod', 'opengpio'],
};
const REGISTER_WORD = /\bregisterUsedResource\b/;
// a method call (this.registerUsedResource(, api.registerUsedResource!(, adapter?.registerUsedResource?.();
// a plain registerUsedResource(this, ...) is the adapter's own wrapper, checked where it calls the method
const REGISTER_CALL = /\??\.\s*registerUsedResource\s*!?\s*(?:\?\.\s*)?\(/g;
// a socket that shares its port (multicast, mDNS) is not exclusive
// Known limit: decided per file.
const SHARED = /\breuseAddr\s*:\s*true\b/;
// Known limit: a guard by feature or by existence is accepted anywhere in the file.
const GUARD = /\bsupportsFeature\b[\s\S]{0,80}CONTROLLER_USED_RESOURCES|\btypeof\s+[\w$.]*registerUsedResource\b/;

const importRe = name =>
    new RegExp(`(?:require\\s*\\(\\s*|\\bfrom\\s+|\\bimport\\s*\\(\\s*)(["'\`])${name.replace(/[/.]/g, '\\$&')}\\1`);
const MODULE_RES = Object.entries(MODULES).map(([type, names]) => ({ type, re: names.map(importRe) }));

/**
 * The first argument of the call whose "(" is at open, as code text; '' when none.
 *
 * @param {ReturnType<typeof import('../source.js').tokenize>} scan
 * @param {number} open
 */
function firstArgument(scan, open) {
    const close = closingIndex(scan.bare, open);
    if (close < 0) {
        return '';
    }
    let depth = 0;
    for (let i = open + 1; i < close; i++) {
        const c = scan.bare[i];
        if ('([{'.includes(c)) {
            depth++;
        } else if (')]}'.includes(c)) {
            depth--;
        } else if (c === ',' && depth === 0) {
            return scan.code.slice(open + 1, i).trim();
        }
    }
    return scan.code.slice(open + 1, close).trim();
}

/** Whether index lies inside the block of a try statement. */
function insideTry(bare, index) {
    let depth = 0;
    for (let i = index - 1; i >= 0; i--) {
        const c = bare[i];
        if (c === '}' || c === ')' || c === ']') {
            depth++;
        } else if (c === '{' || c === '(' || c === '[') {
            if (depth > 0) {
                depth--;
            } else if (c === '{' && /\btry\s*$/.test(bare.slice(Math.max(0, i - 12), i))) {
                return true;
            }
        }
    }
    return false;
}

/** Major version of the js-controller minimum in common.dependencies / globalDependencies, 0 when unknown. */
function controllerMajor(common) {
    let major = 0;
    for (const list of [common.dependencies, common.globalDependencies]) {
        for (const dep of Array.isArray(list) ? list : []) {
            const range = dep && typeof dep === 'object' ? dep['js-controller'] : undefined;
            const m = typeof range === 'string' ? /^\s*(?:>=|\^|~)?\s*v?(\d+)/.exec(range) : null;
            major = m ? Math.max(major, Number(m[1])) : major;
        }
    }
    return major;
}

/**
 * Resources the file opens: [type, index of the place].
 *
 * @param {ReturnType<typeof import('../source.js').tokenize>} scan
 * @param {boolean} nativePort io-package.json has native.port, which js-controller derives itself
 */
function openedResources(scan, nativePort) {
    /** @type {[string, number][]} */
    const found = [];
    if (SERVER.test(scan.bare)) {
        for (const m of scan.bare.matchAll(LISTEN)) {
            const arg = firstArgument(scan, m.index + m[0].length - 1);
            // no port, an event name, a callback, or a port chosen by the system
            if (!arg || /^["'`]/.test(arg) || /=>|^function\b|^0$/.test(arg)) {
                continue;
            }
            // listen(this.config.port) and the like: the port js-controller derives from native.port
            const last = arg.replace(/\s+as\s+\w+$/, '').match(/[\w$]+$/);
            if (nativePort && last && last[0] === 'port') {
                continue;
            }
            found.push(['tcpPort', m.index]);
            break;
        }
    }
    if (UDP_MODULE.test(scan.code) && !SHARED.test(scan.bare)) {
        for (const m of scan.bare.matchAll(BIND)) {
            const arg = firstArgument(scan, m.index + m[0].length - 1);
            // fn.bind(this) is no socket; bind() and bind(0) take a port chosen by the system
            if (/^\d+$/.test(arg) ? arg !== '0' : /^\{|port/i.test(arg)) {
                found.push(['udpPort', m.index]);
                break;
            }
        }
    }
    const serial = SERIAL.exec(scan.bare);
    if (serial) {
        found.push(['serialPort', serial.index]);
    }
    for (const { type, re } of MODULE_RES) {
        const m = re.map(r => r.exec(scan.code)).find(Boolean);
        if (m) {
            found.push([type, m.index]);
        }
    }
    return found;
}

module.exports = {
    code: 'PW5114',
    title: 'Used resources not declared or not registered',
    supersededBy: [],
    check(repo) {
        const io = repo.ioPackageJson;
        const common = io && io.common && typeof io.common === 'object' ? io.common : {};
        const native = io && io.native && typeof io.native === 'object' ? io.native : {};
        const declared = common.declareUsedResources === true;
        const ioText = repo.read('io-package.json') || '';
        const findings = [];
        /** @type {Map<string, {file: string, line: number, count: number}>} first place per resource type */
        const opened = new Map();
        let registers = false;
        const files = repo.sourceFiles.filter(f => !ADMIN_SOURCE.test(f));
        for (const file of files) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            // as a name or as a string (Reflect.get(this, 'registerUsedResource')), not in comments
            registers = registers || REGISTER_WORD.test(scan.code);
            if (!declared) {
                for (const [type, index] of openedResources(scan, 'port' in native)) {
                    const first = opened.get(type);
                    if (first) {
                        first.count++;
                    } else {
                        opened.set(type, { file, line: lineAt(scan.bare, index), count: 1 });
                    }
                }
                const call = REGISTER_CALL.exec(scan.bare);
                REGISTER_CALL.lastIndex = 0;
                if (call) {
                    findings.push({
                        file,
                        line: lineAt(scan.bare, call.index),
                        message:
                            'registerUsedResource is called, but common.declareUsedResources is not true, so js-controller refuses the registration. Please set common.declareUsedResources: true in io-package.json.',
                    });
                }
            } else if (controllerMajor(common) < 8 && !GUARD.test(scan.code)) {
                for (const m of scan.bare.matchAll(REGISTER_CALL)) {
                    if (!insideTry(scan.bare, m.index)) {
                        findings.push({
                            file,
                            line: lineAt(scan.bare, m.index),
                            message:
                                "registerUsedResource is called without a guard. js-controller before 8 does not have it or refuses it, and that must not stop the adapter. Please await it inside try/catch, check this.supportsFeature('CONTROLLER_USED_RESOURCES') first, or require js-controller >= 8.",
                        });
                    }
                }
            }
        }
        for (const [type, { file, line, count }] of opened) {
            const more = count > 1 ? ` (and in ${count - 1} more ${count === 2 ? 'file' : 'files'})` : '';
            findings.push({
                file,
                line,
                message: `The adapter opens a resource of type ${type} here${more}, but common.declareUsedResources is not true. js-controller 8 lists the exclusive resources of all instances and derives only native.port by itself. Please set common.declareUsedResources: true in io-package.json and call registerUsedResource('${type}', ...) once the resource is open.`,
            });
        }
        const deps = repo.packageJson && repo.packageJson.dependencies;
        const library = deps && typeof deps === 'object' && SELF_REGISTERING.some(d => d in deps);
        if (declared && !registers && !library) {
            findings.push({
                file: 'io-package.json',
                line: lineOf(ioText, '"declareUsedResources"'),
                message:
                    'common.declareUsedResources is true, but the adapter never calls registerUsedResource, so js-controller lists none of its resources. Please register each resource once it is open, or remove the flag if the adapter only uses native.port.',
            });
        }
        return findings;
    },
};
