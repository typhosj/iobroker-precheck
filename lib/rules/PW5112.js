'use strict';

module.exports = {
    code: 'PW5112',
    title: 'Direct path into the ioBroker installation',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const file of repo.sourceFiles) {
            const scan = repo.scan(file);
            if (!scan) {
                continue;
            }
            for (const s of scan.strings) {
                if (/\/opt\/iobroker\b/i.test(s.value) || /^\s*sudo\s/.test(s.value)) {
                    findings.push({
                        file,
                        line: s.line,
                        message: `"${s.value.slice(0, 80)}" uses a fixed path into the ioBroker installation or sudo. Please use utils.getAbsoluteDefaultDataDir() or utils.getAbsoluteInstanceDataDir(this) from @iobroker/adapter-core instead.`,
                    });
                }
            }
        }
        return findings;
    },
};
