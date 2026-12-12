'use strict';

const COMMAND =
    /\bgit\s+clone\b|\bpip3?\s+install\b|get-pip\.py|\bnpm\s+(?:install|i)\b|\b(?:curl|wget)\b[^|]*\|\s*(?:sudo\s+)?(?:ba)?sh\b/i;

module.exports = {
    code: 'PW5111',
    title: 'Code downloaded or installed at runtime',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            // Known limit: only files with a child_process string literal are scanned, so log texts like
            // "run npm install" do not fire. Installs run through other libraries (execa, shelljs) or
            // through wrappers in another file are missed.
            if (!scan || !scan.strings.some(s => /^(node:)?child_process$/.test(s.value))) {
                continue;
            }
            for (const s of scan.strings) {
                if (COMMAND.test(s.value)) {
                    findings.push({
                        file,
                        line: s.line,
                        message: `Command "${s.value.slice(0, 80)}" downloads or installs code at runtime. Adapters must bring everything they need through their npm dependencies.`,
                    });
                }
            }
        }
        return findings;
    },
};
