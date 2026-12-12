'use strict';
const { intervalFields } = require('../jsonconfig.js');

module.exports = {
    code: 'PW5501',
    title: 'Interval or timeout field without bounds',
    supersededBy: [],
    check(repo) {
        const findings = [];
        for (const { file, attr, item, line } of intervalFields(repo)) {
            const missing = ['min', 'max'].filter(k => typeof item[k] !== 'number');
            if (missing.length) {
                findings.push({
                    file,
                    line,
                    message: `jsonConfig field "${attr}" has no ${missing.join(' and ')}. Please limit the value range so users cannot enter values that break the adapter or overload a service.`,
                });
            }
        }
        return findings;
    },
};
