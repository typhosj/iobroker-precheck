# Changelog

## **WORK IN PROGRESS**

- New rule PW5115: the adapter class stores its own value in a property of the adapter base
  class that js-controller sets and reads, such as `this.connected`.
- New rule PW5116: a `${…}` placeholder in a string in single or double quotes, which is shown as
  it is instead of the value.
- New rule PW1012: a widget adapter for vis-2 whose name does not start with `vis-2-widgets-`,
  which the maintainers of the ioBroker repository ask for new adapters.

## 1.1.0 (2026-12-14)

- New rules from the review rounds of December 2026: PW0002 (Node.js minimum of a widget
  adapter below 22), PW5303 (deprecated state role), PW6004 (documentation outside
  `doc/<lang>/` or missing in `common.docs`), PW6005 (WORK IN PROGRESS is not the newest changelog
  entry).
- New rule PW5114: resources such as a server port other than `native.port`, a UDP or serial
  port, Bluetooth, USB or GPIO without `common.declareUsedResources`, `registerUsedResource`
  without the flag or without a guard before js-controller 8, and the flag without any registration.
- New rule PW5204: translated texts in the source and in `instanceObjects` without all 11
  languages, which the object check of the repository reports as error E6001.
- New rule PW5503: a column of a jsonConfig table that holds a secret (password field, secret
  name, or a column the table encrypts with the deprecated `encryptedAttributes`) while its path,
  such as `apiKeys.key`, is not in `encryptedNative`.
- 17 new rules, all warnings or suggestions: German texts (PW5201, PW5202, PW1101, PS0001,
  PW5601), fixed German locale (PS5203), state roles (PW5301, PW5302), HTTP timeouts (PW5401,
  PW5402), event handlers (PW5403, PS5407), object deletion and foreign system objects (PW5404,
  PW5406), unused translation keys (PS5602) and README content (PS6002, PS6003).
- PW5113 no longer reports the own instance assigned as default after a URL parameter failed
  validation.
- PW5110 no longer reports `rejectUnauthorized: false` in a file that pins the server certificate
  by its fingerprint.

## 1.0.1 (2026-12-14)

- PW5101 no longer reports adapters without a process of their own (`onlyWWW` or `mode: none`).
- PW5113 no longer reports singleton adapters, whose only instance is 0.

## 1.0.0 (2026-12-14)

- First stable release, unchanged from 1.0.0-alpha.0.

## 1.0.0-alpha.0 (2026-12-14)

- First release: the official RepoChecker plus 15 rules for findings that reviewers raise in the
  pull request to the ioBroker repository, as command line tool and GitHub Action.
