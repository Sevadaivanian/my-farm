import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

test('All DOM IDs referenced in js/main.js exist in index.html', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const mainJs = fs.readFileSync(path.join(ROOT, 'js/main.js'), 'utf8');
  const ids = new Set();
  for (const m of mainJs.matchAll(/getElementById\(['"]([a-zA-Z0-9_-]+)['"]\)/g)) {
    ids.add(m[1]);
  }
  assert.ok(ids.size >= 15);
  for (const id of ids) {
    assert.ok(
      html.includes(`id="${id}"`) || html.includes(`id='${id}'`),
      `Element #${id} in js/main.js must exist in index.html`
    );
  }
});

test('Mobile viewport and Telegram WebApp SDK included in index.html', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('telegram-web-app.js'));
  assert.ok(html.includes('viewport-fit=cover'));
});
