import { preview } from 'vite';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { env } from 'node:process';

const output = 'artifacts/add-match-calendar/browser-T006';
const language = process.argv[2];
if (language && !['zh', 'en'].includes(language)) throw new Error('请指定 zh 或 en');
const grepArgs = language ? ['--grep', `${language} ·`] : [];
const results = language ? `${output}/receipt-${language}` : `${output}/receipt-results`;
const server = await preview({ preview: { host: '127.0.0.1', port: 4386 } });
const baseURL = server.resolvedUrls.local[0];
const testEnv = {
  ...env,
  CI: '1',
  PLAYWRIGHT_BROWSERS_PATH: 'C:\\Users\\admin\\AppData\\Local\\ms-playwright',
  T006_PREVIEW_URL: baseURL,
};
delete testEnv.MATCH_CALENDAR_CAPTURE_SAMPLES;

try {
  console.log(`Vite preview: ${baseURL}`);
  const child = spawn(process.execPath, [
    'node_modules/playwright/cli.js', 'test', 'e2e/match-calendar.spec.js',
    '--config', `${output}/isolated-preview.config.mjs`,
    '--output', results, '--reporter', 'list', ...grepArgs,
    '--fully-parallel', '--workers', '2',
  ], { stdio: 'inherit', env: testEnv });
  const [exitCode] = await once(child, 'exit');
  process.exitCode = exitCode ?? 1;
} finally {
  await server.close();
}
