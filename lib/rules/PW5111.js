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
            // only files that load child_process; this keeps log texts like "run npm install" out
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
