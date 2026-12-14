# iobroker-precheck

**Unofficial.** iobroker-precheck is not an ioBroker tool and has no say in whether an adapter is
accepted. The reviewers decide; a clean run is no promise.

It runs the official [ioBroker RepoChecker](https://github.com/ioBroker/ioBroker.repochecker) and
adds fixed rules for findings that reviewers currently raise only in the PR to the ioBroker
repository. You see them on every push instead of weeks later.

All rules are deterministic: the same repository gives the same result. No AI, no network access
inside a rule.

## Use as GitHub Action

```yaml
name: Precheck
on: [push, pull_request]
permissions:
    contents: read
jobs:
    precheck:
        runs-on: ubuntu-latest
        steps:
            - uses: actions/checkout@v7
            - uses: typhosj/iobroker-precheck@v1
```

Inputs: `path` (default `.`), `fail-on` (`error`, `warning`, `never`; default `error`),
`official` (default `true`), `github-token` (default: the workflow token). The step writes a
summary and annotates the files. Note: the Action sets up Node.js 24 for the rest of the job.

## Use on the command line

```bash
npx iobroker-precheck [path] [--no-official] [--fail-on warning] [--json | --markdown]
```

The official checker reads your repository **on GitHub** (remote `origin`, current branch, or
`--repo`/`--branch`); the rules read the **local** folder. Set `GITHUB_TOKEN` to avoid GitHub rate
limits; avoid `--github-token` on shared machines, it is visible in the process list.

Exit code: 1 when there is an error (or a warning with `--fail-on warning`), or when the official
checker failed; 0 otherwise; 2 for wrong usage.

## Rules

Codes: `PE` error, `PW` warning, `PS` suggestion. The digits follow RepoChecker's ranges.

| Code   | Finding                                                                            |
| ------ | ---------------------------------------------------------------------------------- |
| PS0001 | German `package.json` description                                                  |
| PW0002 | Widget adapter (`onlyWWW`) allows Node.js below 22                                 |
| PE1001 | Icon is the unchanged template icon                                                |
| PE1002 | Icon content does not match its file extension                                     |
| PS1003 | PNG and SVG icon both present, one unused                                          |
| PW1010 | `common.adminTab.name` not translated into all 11 languages                        |
| PW1011 | `common.adminTab.name` does not contain the adapter name                           |
| PW1012 | Widget adapter for vis-2 not named `vis-2-widgets-<name>`                          |
| PW1101 | German words in `native` keys                                                      |
| PW5101 | Writable states, but no `subscribeStates()` call                                   |
| PW5110 | TLS certificate validation disabled                                                |
| PW5111 | Code downloaded or installed at runtime (`git clone`, `pip install`, `curl \| sh`) |
| PW5112 | Fixed path into the ioBroker installation (`/opt/iobroker`) or `sudo`              |
| PW5113 | Hardcoded own instance (`<adapter>.0`)                                             |
| PW5114 | Used resources (ports, serial, Bluetooth) not declared or not registered           |
| PW5115 | Own value stored in a base class property such as `this.connected`                 |
| PW5116 | `${…}` placeholder in a string in single or double quotes                          |
| PW5201 | German log message                                                                 |
| PW5202 | German object name, description or state text                                      |
| PS5203 | Fixed German locale (`'de-DE'`) for dates and numbers                              |
| PW5204 | Translated text without all 11 languages (source and `instanceObjects`)            |
| PW5301 | Unknown state role in the source                                                   |
| PW5302 | State `type`/`read`/`write` contradicts the role                                   |
| PW5303 | Deprecated state role (e.g. `indicator.reachable`)                                 |
| PW5401 | axios without any timeout                                                          |
| PW5402 | `fetch()` without a `signal`                                                       |
| PW5403 | `onStateChange` never checks `ack`                                                 |
| PW5404 | Object deletion without a `common.custom` check                                    |
| PW5406 | Write to a foreign `system.adapter.*` / `system.host.*` object                     |
| PS5407 | Event handler that only logs                                                       |
| PW5501 | jsonConfig interval/timeout field without `min`/`max`                              |
| PW5502 | jsonConfig interval maximum above the Node.js timer limit                          |
| PW5503 | Secret column of a jsonConfig table not in `encryptedNative`                       |
| PW5601 | German text in the English translations                                            |
| PS5602 | Translation keys used nowhere                                                      |
| PW6001 | Install instructions (GitHub, npm) in `README-*.md`, `README.*.md` or `docs/`      |
| PS6002 | README too short or without a product link                                         |
| PS6003 | Developer instructions (`npm run`) in the README                                   |
| PW6004 | Documentation outside `doc/<lang>/` or missing in `common.docs`                    |
| PW6005 | `WORK IN PROGRESS` is not the newest changelog entry                               |
| PW7001 | Author name differs between package.json, io-package.json, LICENSE and README      |
| PW9001 | Stray files (`*.bak`, `README.html`, `=1.2.3` …)                                   |

A rule that the official RepoChecker takes over goes quiet automatically and is removed in the
next major version. New rules can make a run fail that passed before; pin a version tag if you
want no surprises.

## License

MIT License

Copyright (c) 2026 typhosj

See [LICENSE](LICENSE).
