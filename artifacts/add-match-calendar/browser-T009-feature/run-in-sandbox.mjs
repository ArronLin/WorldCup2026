import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, resolve } from 'node:path';
import { preview } from 'vite';

const root = 'artifacts/add-match-calendar';
const featureRoot = root + '/browser-T009-feature';
const fullRoot = root + '/browser-T009-full';
const mode = process.argv[2];
assert(['feature', 'full'].includes(mode));
assert(!('MATCH_CALENDAR_CAPTURE_SAMPLES' in process.env), '父进程中仍有采集开关');
const feature = mode === 'feature';
const destination = feature ? featureRoot : fullRoot;
const { build } = JSON.parse(readFileSync(featureRoot + '/build.json', 'utf8'));
assert.match(build, /^[0-9a-f]{64}$/);
mkdirSync(destination, { recursive: true });
assert(!existsSync(destination + '/isolated'), '独立回归目录已存在');
const server = await preview({ preview: { host: '127.0.0.1', port: 4173, strictPort: true, open: false } });
let exitCode;
try {
  const sampleDir = root + '/samples/' + build;
  if (feature && existsSync(sampleDir)) {
    const archive = featureRoot + '/default-preview-samples';
    const source = realpathSync(sampleDir);
    assert.equal(dirname(source), realpathSync(root + '/samples'));
    assert.equal(basename(source), build);
    assert.equal(dirname(resolve(archive)), realpathSync(featureRoot));
    assert(!existsSync(sampleDir + '/manifest.json') && !existsSync(archive));
    renameSync(source, archive);
  }
  const require = createRequire(import.meta.url);
  const args = [require.resolve('@playwright/test/cli'), 'test', '--config', root + '/browser-T008/playwright.sandbox.config.mjs',
    '--output', destination + '/isolated', '--reporter=line,json'];
  if (feature) args.push('e2e/match-calendar.spec.js');
  const env = {
    ...process.env,
    CI: '1',
    PLAYWRIGHT_BROWSERS_PATH: 'C:/Users/admin/AppData/Local/ms-playwright',
    PLAYWRIGHT_JSON_OUTPUT_FILE: destination + '/isolated-results.json',
    MATCH_CALENDAR_BUILD_ID: build,
  };
  if (feature) env.MATCH_CALENDAR_CAPTURE_SAMPLES = '1';
  exitCode = await new Promise((done, fail) => {
    const child = spawn(process.execPath, args, { env, stdio: 'inherit', windowsHide: true });
    child.once('error', fail);
    child.once('close', (code, signal) => signal ? fail(new Error(signal)) : done(code));
  });
} finally {
  await server.close();
}
writeFileSync(destination + '/isolated-exit.json', JSON.stringify({ exitCode, build, sampleCapture: feature }) + '\n');
assert.equal(exitCode, 0);
const { expected, unexpected, flaky, skipped } = JSON.parse(readFileSync(destination + '/isolated-results.json', 'utf8')).stats;
assert.deepEqual({ expected, unexpected, flaky, skipped }, { expected: feature ? 20 : 106, unexpected: 0, flaky: 0, skipped: 0 });
