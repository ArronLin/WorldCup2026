import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { parse } from '@babel/parser';
import { isProduction, listProduction, sha256, normalize, validateManifest } from '../../../scripts/capture-coverage-baseline.mjs';

const root = 'artifacts/add-match-calendar';
const output = root + '/coverage-T009';
const read = path => readFileSync(path, 'utf8');
const json = path => JSON.parse(read(path));
const bytesHash = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const finalPaths = listProduction(process.cwd());
const sourceHashes = Object.fromEntries(finalPaths.map(path => [path, sha256(read(path))]));
assert.deepEqual(sourceHashes, json(output + '/source-hashes.json'), '覆盖率采集前后生产源码一致');
const reportPath = output + '/coverage-final.json';
const report = new Map(Object.entries(json(reportPath)).map(([path, data]) =>
  [relative(process.cwd(), path).replaceAll('\\', '/'), data]));
const reportSha256 = bytesHash(reportPath);
const repairCommit = 'de75d438906c9b7315e027d36bab3edd815ef665';
const detail = 'src/views/match-detail.js';
const preEditSha256 = '89732e0b95e2ee53890f634c0f08740f8c82fc6e3085e36a1b1420d5773d7c6f';

// 用最长公共子序列对齐语法标记，保留注释和格式变化之外的实际变更位置。
function changedTokens(before, after) {
  const tokenize = source => parse(source, { sourceType: 'module', tokens: true }).tokens
    .filter(token => typeof token.type !== 'string' && token.type.label !== 'eof')
    .map(token => ({ key: source.slice(token.start, token.end), start: token.start, end: token.end }));
  const base = tokenize(before);
  const final = tokenize(after);
  const lengths = Array.from({ length: base.length + 1 }, () => new Uint16Array(final.length + 1));
  for (let i = base.length - 1; i >= 0; i--) {
    for (let j = final.length - 1; j >= 0; j--) {
      lengths[i][j] = base[i].key === final[j].key
        ? 1 + lengths[i + 1][j + 1]
        : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  const changed = [];
  let i = 0;
  let j = 0;
  while (j < final.length) {
    if (base[i]?.key === final[j].key) {
      i++;
      j++;
    } else if (i < base.length && lengths[i + 1][j] > lengths[i][j + 1]) {
      i++;
    } else {
      changed.push(final[j++]);
    }
  }
  return changed;
}

function measure(sources, paths, baselineRoot) {
  const files = [];
  for (const path of paths) {
    const before = sources.get(path);
    const after = normalize(read(path));
    if (before === after) continue;
    const mapping = report.get(path);
    assert(mapping?.branchMap && mapping.b, `缺少分支映射，无法核实可计量出口：${path}`);
    assert.deepEqual(Object.keys(mapping.branchMap), Object.keys(mapping.b), `分支映射和命中项不一致：${path}`);
    const tokens = before === undefined ? null : changedTokens(before, after);
    const starts = [0];
    for (const line of after.split('\n')) starts.push(starts.at(-1) + line.length + 1);
    let changedOffsets;
    if (tokens) {
      const diff = spawnSync('git', ['diff', '--no-index', '--no-ext-diff', '--unified=0', '--', baselineRoot + '/' + path, path], { encoding: 'utf8' });
      assert(diff.status === 0 || diff.status === 1, diff.stderr);
      changedOffsets = [...diff.stdout.matchAll(/^@@ -[\d,]+ \+(\d+)(?:,(\d+))? @@/gm)]
        .filter(([, , count]) => count !== '0')
        .map(([, line, count = '1']) => [starts[Number(line) - 1], starts[Number(line) - 1 + Number(count)]]);
    }
    const overlaps = location => {
      if (!Object.keys(location.start).length && !Object.keys(location.end).length) return false;
      const start = starts[location.start.line - 1] + location.start.column;
      const end = location.end.column === null
        ? starts[location.end.line] - 1
        : starts[location.end.line - 1] + location.end.column;
      assert(Number.isFinite(start) && Number.isFinite(end), `分支位置无效：${path}`);
      return tokens.some(token => token.start < end && token.end > start &&
        changedOffsets.some(([first, last]) => token.start < last && token.end > first));
    };
    const branches = [];
    for (const [id, branch] of Object.entries(mapping.branchMap)) {
      const { type, loc, locations } = branch;
      const hits = mapping.b[id];
      assert(hits.length === locations.length && hits.every(hit => Number.isInteger(hit) && hit >= 0),
        `出口映射无效：${path}#${id}`);
      if (tokens && ![loc, ...locations].some(overlaps)) continue;
      branches.push({
        id, type, location: loc,
        exits: locations.map((location, index) => ({
          location,
          implicit: !Object.keys(location.start).length && !Object.keys(location.end).length,
          hits: hits[index],
        })),
      });
    }
    files.push({ path, sourceSha256: sourceHashes[path], baselineSourceSha256: before === undefined ? null : sha256(before), branches });
  }
  const exits = files.flatMap(file => file.branches.flatMap(branch => branch.exits));
  const total = exits.length;
  const hit = exits.filter(exit => exit.hits > 0).length;
  assert(total > 0, '无已核实的可计量分支出口');
  return { status: hit * 5 >= total * 4 ? '通过' : '未通过', hit, total, ratio: hit / total, fraction: `${hit}/${total}`, files };
}

const auditScope = operation => {
  try { return operation(); }
  catch (error) { return { status: '未核验', reason: error.message }; }
};

const git = (...args) => {
  const result = spawnSync('git', args, { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
};

const repair = auditScope(() => {
  assert.equal(git('rev-parse', 'HEAD').trim(), repairCommit);
  const baselineRoot = output + '/before-edit';
  const snapshot = baselineRoot + '/' + detail;
  const actual = bytesHash(snapshot);
  assert.equal(actual, preEditSha256, 'T009 修改前工作区快照摘要');
  const before = normalize(read(snapshot));
  const committed = normalize(git('show', repairCommit + ':' + detail));
  assert.notEqual(before, committed, '明确区分已提交源码和 T009 修改前的工作区源码');
  return {
    baseline: { commit: repairCommit, committedSourceSha256: sha256(committed), snapshot, preEditSha256: actual },
    ...measure(new Map([[detail, before]]), [detail], baselineRoot),
  };
});

const feature = auditScope(() => {
  const manifestPath = root + '/prechange-manifest.json';
  const manifest = json(manifestPath);
  validateManifest(manifest);
  const baselinePath = root + '/prechange-baseline.json/baseline.json';
  const baseline = json(baselinePath);
  const expectedCommit = 'de75d438906c9b7315e027d36bab3edd815ef665';
  const manifestSha256 = sha256(read(manifestPath));
  assert.equal(manifest.baseCommit, expectedCommit);
  assert.deepEqual(baseline, { ...manifest, sourceRoot: 'sources', manifestSha256 });
  assert.equal(expectedCommit, repairCommit);
  const gitPaths = git('ls-tree', '-r', '--name-only', expectedCommit, '--', 'src', 'netlify/functions')
    .split(/\r?\n/).filter(isProduction).sort();
  const frozenRoot = root + '/prechange-baseline.json/sources';
  assert.deepEqual(gitPaths, manifest.files.map(file => file.path).sort());
  assert.deepEqual(listProduction(frozenRoot), gitPaths);
  const sources = new Map(manifest.files.map(({ path, sha256: expected }) => {
    const source = normalize(read(frozenRoot + '/' + path));
    assert.equal(sha256(source), expected, path);
    assert.equal(sha256(git('show', expectedCommit + ':' + path)), expected, path);
    return [path, source];
  }));
  assert(gitPaths.every(path => finalPaths.includes(path)), '最终树缺少基线生产文件');
  return {
    baseline: { manifestPath, manifestSha256, baselinePath, baselineSha256: bytesHash(baselinePath), commit: expectedCommit, files: sources.size },
    ...measure(sources, finalPaths, frozenRoot),
  };
});

const result = {
  threshold: 0.8,
  report: { path: reportPath, sha256: reportSha256, sourceHashes },
  method: '新增模块计入 V8 报告中所有分支出口。已有模块纳入分支位置或任一出口与新增或替换语法标记重叠的整个分支。未加载文件由 V8 全量包含配置提供零命中映射。分母保留全部出口。',
  exclusions: ['静态词典、纯 HTML 字面文本和测试夹具没有可计量业务分支。模板内的可执行分支按源码映射核验。'],
  repair,
  feature,
};
writeFileSync(output + '/changed-branches.json', JSON.stringify(result, null, 2) + '\n');
for (const [scope, outcome] of Object.entries({ repair, feature })) {
  console.log(scope, outcome.status, outcome.fraction ?? outcome.reason);
  if (outcome.status !== '通过') process.exitCode = 1;
}

