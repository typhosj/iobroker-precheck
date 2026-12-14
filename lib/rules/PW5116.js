'use strict';

// ${name} or ${obj.name}: what a template literal would replace
const PLACEHOLDER = /\$\{\s*[A-Za-z_$][\w$]*(?:\s*\??\.\s*[A-Za-z_$][\w$]*)*\s*\}/g;
// a string argument of replace/replaceAll/split: the adapter fills such placeholders itself
const REPLACE_ARGUMENT = /\.\s*(?:replace|replaceAll|split)\s*\(\s*$/;
// "\${" or "\$\{" in a regular expression or string: the adapter has its own template engine
const TEMPLATE_ENGINE = /\\\$\\\{|\\\$\{|\[\$\]\\?\{/;

module.exports = {
    code: 'PW5116',
    title: 'Template placeholder in a quoted string',
    supersededBy: [],
    check(repo) {
        const scans = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            const text = repo.read(file);
            if (scan && text !== null) {
                scans.push({ file, scan, text });
            }
        }
        // Placeholders the adapter replaces itself, anywhere in the sources.
        const filled = new Set();
        for (const { scan } of scans) {
            // Known limit: one template engine anywhere silences the rule for the whole adapter.
            if (TEMPLATE_ENGINE.test(scan.code)) {
                return [];
            }
            for (const s of scan.strings) {
                if (REPLACE_ARGUMENT.test(scan.bare.slice(Math.max(0, s.index - 200), s.index))) {
                    for (const p of s.value.match(PLACEHOLDER) || []) {
                        filled.add(p);
                    }
                }
            }
        }
        const findings = [];
        for (const { file, scan, text } of scans) {
            for (const s of scan.strings) {
                const quote = text[s.index];
                if (quote !== "'" && quote !== '"') {
                    continue;
                }
                if (REPLACE_ARGUMENT.test(scan.bare.slice(Math.max(0, s.index - 200), s.index))) {
                    continue;
                }
                const open = (s.value.match(PLACEHOLDER) || []).filter(p => !filled.has(p));
                if (open.length) {
                    findings.push({
                        file,
                        line: s.line,
                        message: `"${open[0]}" stands in a string in ${quote === "'" ? 'single' : 'double'} quotes, so it is shown as it is and no value is inserted. Please use backticks (a template literal) if the value is meant to be inserted.`,
                    });
                }
            }
        }
        return findings;
    },
};
