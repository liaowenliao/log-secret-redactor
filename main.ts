#!/usr/bin/env node
// Fastest Log Secret Redactor
// Reads raw log text and redacts secrets in this exact order:
//   1. API tokens:  /(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g -> [KEY]
//   2. Emails:      /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g -> [EMAIL]
//   3. Card numbers:/\b(?:\d{4}[- ]?){3}\d{4}\b/g -> [CARD]
// Everything else is preserved byte-for-byte (latin1 maps byte <-> code unit).

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const RE_KEY = /(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g;
const RE_EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const RE_CARD = /\b(?:\d{4}[- ]?){3}\d{4}\b/g;

export function redactText(text: string): string {
  return text
    .replace(RE_KEY, '[KEY]')
    .replace(RE_EMAIL, '[EMAIL]')
    .replace(RE_CARD, '[CARD]');
}

export function redactBuffer(buf: Buffer): Buffer {
  // All regexes only match ASCII bytes, so latin1 is a lossless and fast
  // one-byte-per-code-unit view of arbitrary input.
  return Buffer.from(redactText(buf.toString('latin1')), 'latin1');
}

export function run(inDir: string, outDir: string): boolean {
  const entries = readdirSync(inDir).filter((name) => name.endsWith('.in'));
  if (entries.length === 0) {
    return false;
  }
  mkdirSync(outDir, { recursive: true });
  for (const name of entries) {
    const id = name.slice(0, -3);
    const input = readFileSync(join(inDir, name));
    const output = redactBuffer(input);
    writeFileSync(join(outDir, id + '.out'), output);
  }
  return true;
}

function main(): void {
  const inDir = process.argv[2] || '/input';
  const outDir = process.argv[3] || '/output';

  if (existsSync(inDir) && run(inDir, outDir)) {
    return;
  }

  // Pipe mode: read all of stdin, write redacted bytes to stdout.
  const chunks: Buffer[] = [];
  process.stdin.on('data', (chunk: Buffer) => chunks.push(chunk));
  process.stdin.on('end', () => {
    const input = Buffer.concat(chunks);
    process.stdout.write(redactBuffer(input));
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
