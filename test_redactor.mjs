#!/usr/bin/env node
// Test suite for the log secret redactor. Uses Node standard library only.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { redactBuffer, redactText } from './main.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const MAIN = join(HERE, 'main.mjs');
let passed = 0;

function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err && err.stack ? err.stack : err);
    process.exitCode = 1;
  }
}

function runPipe(input) {
  const res = spawnSync(process.execPath, [MAIN], {
    input,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error(`pipe mode exited ${res.status}: ${res.stderr.toString()}`);
  }
  return res.stdout;
}

// Independent reference implementation of the required order.
function reference(buf) {
  let s = buf.toString('latin1');
  s = s.replace(/(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]');
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL]');
  s = s.replace(/\b(?:\d{4}[- ]?){3}\d{4}\b/g, '[CARD]');
  return Buffer.from(s, 'latin1');
}

// 1. Official sample: email + sk_ token (>= 12 chars after prefix).
check('official sample via pipe: user=alice@example.com token=sk_...', () => {
  const token = 'sk_' + 'Ab12Cd34Ef56';
  const input = Buffer.from(`user=alice@example.com token=${token}\n`, 'latin1');
  const out = runPipe(input);
  assert.equal(out.toString('latin1'), 'user=[EMAIL] token=[KEY]\n');
});

// 2a. Token variants: pk_, mfk_ hit; short sk_ does not.
check('pk_ and mfk_ tokens are redacted', () => {
  assert.equal(redactText('pk_abcdefghijkl'), '[KEY]');
  assert.equal(redactText('mfk_abcdefghijkl'), '[KEY]');
  assert.equal(redactText('x=mfk_0123456789ab y'), 'x=[KEY] y');
});

check('sk_ token shorter than 12 chars is not redacted', () => {
  assert.equal(redactText('sk_short12345'), 'sk_short12345'); // 11 chars
  assert.equal(redactText('sk_abcdefghijk'), 'sk_abcdefghijk'); // 11 chars
  assert.equal(redactText('sk_abcdefghijkl'), '[KEY]'); // 12 chars boundary
});

check('token regex allows letters, digits, underscore, hyphen', () => {
  assert.equal(redactText('sk_aB3_-zZ9_xY-1'), '[KEY]');
  // Token stops at characters outside its class.
  assert.equal(redactText('sk_abcdefghijkl!'), '[KEY]!');
});

// 2b. Email hits and misses.
check('ordinary email addresses are redacted', () => {
  assert.equal(redactText('mail alice@example.com now'), 'mail [EMAIL] now');
  assert.equal(redactText('a.b+tag_1%x@sub.example.co.uk'), '[EMAIL]');
});

check('non-email text and too-short TLD are not redacted', () => {
  assert.equal(redactText('not-an-email @ example'), 'not-an-email @ example');
  assert.equal(redactText('user@example.c'), 'user@example.c');
  assert.equal(redactText('user@localhost'), 'user@localhost');
});

// 2c. Card formats and false-positive guards.
check('16-digit cards with hyphen, space, or no separator match', () => {
  assert.equal(redactText('card 1234-5678-9012-3456 end'), 'card [CARD] end');
  assert.equal(redactText('card 1234 5678 9012 3456 end'), 'card [CARD] end');
  assert.equal(redactText('card 1234567890123456 end'), 'card [CARD] end');
  assert.equal(redactText('1234567890123456'), '[CARD]');
});

check('15-digit and 17-digit digit runs are not matched', () => {
  const d15 = '123456789012345';
  const d17 = '12345678901234567';
  assert.equal(redactText(d15), d15);
  assert.equal(redactText(d17), d17);
  assert.equal(redactText(`a ${d15} b`), `a ${d15} b`);
  assert.equal(redactText(`a ${d17} b`), `a ${d17} b`);
});

check('mixed separators and non-boundary cards follow regex semantics', () => {
  // Each separator is independently optional, so mixed separators also match.
  assert.equal(redactText('1234-5678 9012-3456'), '[CARD]');
  assert.equal(redactText('1234-5678-9012 3456'), '[CARD]');
  assert.equal(redactText('x1234567890123456y'), 'x1234567890123456y');
  // \b treats underscore as a word character, so no match next to _.
  assert.equal(redactText('_1234567890123456'), '_1234567890123456');
});

// 3. Ordering: token replacement happens before email replacement.
check('ordering: token-like string containing @ matches sequential replacement', () => {
  const samples = [
    'sk_abcdefghijklmnop@example.com',
    'contact sk_abcdefghijklmnop@example.com now',
    'alice.sk_abcdefghijklmnop@example.com',
    'prefixpk_abcdefghijklmnop@example.com',
  ];
  for (const s of samples) {
    const input = Buffer.from(s, 'latin1');
    assert.deepEqual(redactBuffer(input), reference(input));
    assert.equal(redactText(s), reference(input).toString('latin1'));
  }
  assert.equal(
    redactText('sk_abcdefghijkl@example.com'),
    '[KEY]@example.com'
  );
});

check('ordering: email runs before card regex', () => {
  const s = '1234-5678-9012-3456@example.com';
  const input = Buffer.from(s, 'latin1');
  assert.deepEqual(redactBuffer(input), reference(input));
  assert.equal(redactText(s), '[EMAIL]');
});

// 4. Byte-for-byte preservation.
check('empty input stays empty', () => {
  assert.deepEqual(redactBuffer(Buffer.alloc(0)), Buffer.alloc(0));
  assert.deepEqual(runPipe(Buffer.alloc(0)), Buffer.alloc(0));
});

check('no-match text preserved including missing trailing newline', () => {
  const s = 'hello world\nplain log line without newline';
  const out = runPipe(Buffer.from(s, 'latin1'));
  assert.equal(out.toString('latin1'), s);
});

check('binary-safe bytes preserved exactly', () => {
  const bytes = Buffer.from([
    0x00, 0x01, 0x7f, 0x80, 0xfe, 0xff, 0x0d, 0x0a,
    0x73, 0x6b, 0x5f, // "sk_"
    0x61, 0x62, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x6b, 0x6c,
    0x00, 0x80, 0xff,
  ]);
  // Replace only the exact ASCII token bytes, keeping all surrounding bytes.
  const out = runPipe(bytes);
  const intIdx = bytes.indexOf(Buffer.from('sk_abcdefghijkl', 'latin1'));
  const exp = Buffer.concat([
    bytes.subarray(0, intIdx),
    Buffer.from('[KEY]', 'latin1'),
    bytes.subarray(intIdx + 'sk_abcdefghijkl'.length),
  ]);
  assert.deepEqual(out, exp);
  // Pure binary with no matches is unchanged.
  const binary = Buffer.from([0x00, 0x80, 0xff, 0xfe, 0x0a, 0x00]);
  assert.deepEqual(runPipe(binary), binary);
});

// 5. File mode using argv[2]/argv[3] overrides.
check('file mode: multiple .in files to .out files in override dirs', () => {
  const root = mkdtempSync(join(tmpdir(), 'redactor-test-'));
  try {
    const inDir = join(root, 'in');
    const outDir = join(root, 'out-not-created');
    mkdirSync(inDir);
    const cases = {
      'a': 'user=alice@example.com token=sk_abcdefghijkl\n',
      'b': 'card=1234 5678 9012 3456 mail=bob@example.org\n',
      'app.1': 'no secrets here',
      'empty': '',
    };
    for (const [id, content] of Object.entries(cases)) {
      writeFileSync(join(inDir, id + '.in'), Buffer.from(content, 'latin1'));
    }
    // Non-.in files must be ignored.
    writeFileSync(join(inDir, 'ignore.txt'), 'sk_abcdefghijkl');

    const res = spawnSync(process.execPath, [MAIN, inDir, outDir], {
      encoding: 'buffer',
    });
    assert.equal(res.status, 0, res.stderr.toString());
    assert.equal(res.stdout.length, 0);
    assert.equal(res.stderr.length, 0);

    const expected = {
      'a': 'user=[EMAIL] token=[KEY]\n',
      'b': 'card=[CARD] mail=[EMAIL]\n',
      'app.1': 'no secrets here',
      'empty': '',
    };
    for (const [id, content] of Object.entries(expected)) {
      assert.equal(
        readFileSync(join(outDir, id + '.out')).toString('latin1'),
        content
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// 6. ~10MB mixed log performance test.
check('large ~10MB mixed log completes with correct sampled output', () => {
  const root = mkdtempSync(join(tmpdir(), 'redactor-large-'));
  try {
    const inDir = join(root, 'in');
    const outDir = join(root, 'out');
    mkdirSync(inDir);
    const line1 = 'INFO request user=alice@example.com token=sk_AbCdEfGhIjKlMn card=4111-2222-3333-4444\n';
    const line2 = 'DEBUG plain log line with no sensitive data, 123456789012345\n';
    const line3 = 'WARN mail=bob@example.org card=5555 6666 7777 8888\n';
    const block = line1 + line2 + line3;
    const targetBytes = 10 * 1024 * 1024;
    const repeats = Math.ceil(targetBytes / Buffer.byteLength(block, 'latin1'));
    let content = block.repeat(repeats);
    content = content.slice(0, targetBytes); // may cut a line; regex handles it
    const inputBuf = Buffer.from(content, 'latin1');
    writeFileSync(join(inDir, 'big.in'), inputBuf);

    const started = process.hrtime.bigint();
    const res = spawnSync(process.execPath, [MAIN, inDir, outDir], {
      encoding: 'buffer',
    });
    const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
    assert.equal(res.status, 0, res.stderr.toString());
    const outBuf = readFileSync(join(outDir, 'big.out'));
    assert.ok(outBuf.length > 0);
    const expected = reference(inputBuf);
    assert.ok(outBuf.equals(expected), 'large output must exactly match reference');
    assert.ok(
      outBuf.toString('latin1').startsWith(
        'INFO request user=[EMAIL] token=[KEY] card=[CARD]\n' +
          'DEBUG plain log line with no sensitive data, 123456789012345\n' +
          'WARN mail=[EMAIL] card=[CARD]\n'
      )
    );
    assert.ok(
      !outBuf.includes(Buffer.from('alice@example.com')),
      'no email should remain'
    );
    assert.ok(!outBuf.includes(Buffer.from('sk_')), 'no token should remain');
    console.log(
      `  large case: input=${inputBuf.length} bytes, output=${outBuf.length} bytes, ` +
        `wall_time=${(elapsedMs / 1000).toFixed(3)}s (including subprocess startup)`
    );
    assert.ok(elapsedMs < 30000, `large case too slow: ${elapsedMs}ms`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

if (process.exitCode) {
  console.error(`\nTESTS FAILED (${passed} passed)`);
  process.exit(1);
} else {
  console.log(`\nALL TESTS PASSED`);
  console.log(`total tests passed: ${passed}`);
}
