[![make.fun · u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![rank](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/liaowenliao/log-secret-redactor/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![reward](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/liaowenliao/log-secret-redactor/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)

# Fastest Log Secret Redactor

Node.js (standard library only) log redactor for the make.fun bounty
`u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f`.

## Behavior

Reads raw log bytes and applies the three replacements in this exact order:

1. API tokens: `/(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g` → `[KEY]`
2. Emails: `/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g` → `[EMAIL]`
3. 16-digit cards: `/\b(?:\d{4}[- ]?){3}\d{4}\b/g` → `[CARD]`

Everything else is preserved byte-for-byte. Input bytes are viewed as
`latin1` (one byte per UTF-16 code unit) and written back as `latin1`, which
is lossless for arbitrary bytes because all regexes match ASCII only.

## Modes

- **File mode:** if the input directory exists and contains `.in` files,
  each `<id>.in` is processed into `<id>.out` in the output directory
  (created if missing).
  - Defaults: `/input` → `/output` (if `/input` has `.in` files).
  - Overrides: `node main.mjs <inDir> <outDir>`.
- **Pipe mode:** otherwise reads all of stdin and writes the redacted bytes
  to stdout.

```sh
# Pipe mode
printf 'user=alice@example.com token=sk_AbCdEfGhIjKlMn\n' | node main.mjs

# File mode with overrides
node main.mjs /tmp/in /tmp/out
```

## Tests

```sh
node test_redactor.mjs
```

Covers the official sample, token/email/card hits and non-hits (including
short tokens, 15/17-digit false-positive guards, card separators), ordering,
byte-for-byte preservation (empty, no-match, binary), file mode via
directory overrides, and a ~10 MB mixed-log performance check. Results are
recorded in `TEST-RESULT.txt`.
