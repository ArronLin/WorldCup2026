import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';

const feature = 'artifacts/add-match-calendar/browser-T009-feature';
const full = 'artifacts/add-match-calendar/browser-T009-full';
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const digest = data => createHash('sha256').update(data).digest('hex');
const paths = dir => readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => (entry.parentPath + '/' + entry.name).replaceAll('\\', '/')).sort();
const build = json(feature + '/build.json');
const files = paths('dist').map(path => ({ path: path.slice('dist/'.length), sha256: digest(readFileSync(path)) }));
assert.deepEqual(files, build.files);
assert.equal(digest(JSON.stringify(files)), build.build);

const observations = paths(feature + '/isolated').filter(path => path.endsWith('/observations.json')).map(json);
const samples = observations.flatMap(record => Object.values(record).flatMap(value => value?.sample ? [value.sample] : []))
  .sort((a, b) => a.path.localeCompare(b.path));
assert(paths(full + '/isolated').filter(path => path.endsWith('/observations.json')).map(json)
  .every(record => !Object.values(record).some(value => value?.sample)), '全量回归不得采集样本');
const sampleRoot = 'artifacts/add-match-calendar/samples/' + build.build;
const manifestPath = sampleRoot + '/manifest.json';
assert.deepEqual(samples.map(sample => sample.lang + ':' + sample.variant).sort(),
  ['en:rescheduled-fixture', 'en:snapshot', 'zh:rescheduled-fixture', 'zh:snapshot']);
assert.deepEqual(paths(sampleRoot).filter(path => path !== manifestPath), samples.map(sample => sample.path).sort());
for (const sample of samples) {
  const { build: sampleBuild, path, lang, variant, matchId, uid, utc, sha256 } = sample;
  assert.equal(sampleBuild, build.build);
  assert.equal(matchId, 1);
  assert.equal(path, `${sampleRoot}/${lang}/match-1/${variant}/worldcup-2026-match-1.ics`);
  const bytes = readFileSync(path);
  assert.equal(digest(bytes), sha256, path);
  assert.equal(uid, 'worldcup-2026-match-1@worldcup2026');
  assert.equal(utc, variant === 'snapshot' ? '20260611T190000Z' : '20260612T200000Z');
  const lines = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/\r\n[ \t]/g, '').split('\r\n');
  assert.equal(lines.filter(line => line === 'BEGIN:VEVENT').length, 1);
  assert.equal(lines.filter(line => line === 'END:VEVENT').length, 1);
  for (const [name, value] of Object.entries({ UID: uid, DTSTART: utc, SUMMARY: sample.summary, LOCATION: sample.venue, DESCRIPTION: sample.description })) {
    assert.deepEqual(lines.filter(line => line.startsWith(name + ':')), [name + ':' + value], path);
  }
}
if (!process.argv.includes('--check-only')) {
  for (const [destination, count, sampleCapture] of [[feature, 20, true], [full, 106, false]]) {
    const { expected, unexpected, flaky, skipped } = json(destination + '/isolated-results.json').stats;
    assert.deepEqual({ expected, unexpected, flaky, skipped }, { expected: count, unexpected: 0, flaky: 0, skipped: 0 });
    assert.deepEqual(json(destination + '/isolated-exit.json'), { exitCode: 0, build: build.build, sampleCapture });
  }
  const manifest = { build: build.build, samples, manualAcceptance: 'AC22 待授权 QA 签认' };
  if (existsSync(manifestPath)) assert.deepEqual(json(manifestPath), manifest);
  else writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
}
console.log(build.build, samples.length);

