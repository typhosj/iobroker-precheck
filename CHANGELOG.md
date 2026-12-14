# Changelog

## **WORK IN PROGRESS**

- New rules from the review rounds of December 2026: PW0002 (Node.js minimum of a widget
  adapter below 22), PW5303 (deprecated state role), PW6004 (documentation outside
  `doc/<lang>/` or missing in `common.docs`), PW6005 (WORK IN PROGRESS is not the newest changelog
  entry).
- Batch 2: 17 heuristic rules (warnings and suggestions) for German texts, state roles, HTTP
  timeouts, event handlers, object deletion, translation keys and README content, checked for
  false alarms against the 30 newest adapters of the latest repository.
- PW5113 no longer reports the own instance assigned as default after a URL parameter failed
  validation.

## 1.0.1 (2026-12-14)

- PW5101 no longer reports adapters without a process of their own (`onlyWWW` or `mode: none`).
- PW5113 no longer reports singleton adapters, whose only instance is 0.

## 1.0.0 (2026-12-14)

- First stable release, unchanged from 1.0.0-alpha.0.

## 1.0.0-alpha.0 (2026-12-14)

- First release: the official RepoChecker plus 15 rules for findings that reviewers raise in the
  pull request to the ioBroker repository, as command line tool and GitHub Action.
