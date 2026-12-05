import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workflow = await readFile(new URL('../.github/workflows/android.yml', import.meta.url), 'utf8');

test('Android debug workflow serializes branch builds and cancels stale runs', () => {
  assert.match(workflow, /concurrency:\s*group:\s*miftah-android-debug-\$\{\{\s*github\.ref\s*\}\}\s*cancel-in-progress:\s*true/);
});

test('Android workflow skips main and verifies APK archive plus checksum', () => {
  assert.match(workflow, /if:\s*github\.ref != 'refs\/heads\/main'/);
  assert.match(workflow, /unzip -tq android\/app\/build\/outputs\/apk\/debug\/app-debug\.apk/);
  assert.match(workflow, /sha256sum Miftah-al-Huruf-1\.0\.0-debug\.apk > Miftah-al-Huruf-1\.0\.0-debug\.apk\.sha256/);
  assert.match(workflow, /sha256sum --check Miftah-al-Huruf-1\.0\.0-debug\.apk\.sha256/);
  assert.match(workflow, /release\/Miftah-al-Huruf-1\.0\.0-debug\.apk\.sha256/);
});

test('Android debug workflow covers all isolated reader development cycle branches', () => {
  assert.match(workflow, /branches:\s*\[[^\]]*'dev\/pdf-\*-cycle\*'/, 'all isolated PDF reader cycle branches are covered');
  assert.match(workflow, /branches:\s*\[[^\]]*dev\/pdf-text-reader/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /if:\s*github\.ref != 'refs\/heads\/main'/);
});
