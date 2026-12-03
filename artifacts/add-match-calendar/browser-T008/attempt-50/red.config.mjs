import { readFileSync } from 'node:fs';
import path from 'node:path';
import base from '../../../../vite.config.js';

const snapshots = new Set([
  'src/views/match-detail.js',
  'src/features/match-calendar/controller.js',
]);

export default {
  ...base,
  plugins: [{
    name: 't008-frozen-source',
    enforce: 'pre',
    transform(_code, id) {
      const file = path.relative(process.cwd(), id).replaceAll('\\', '/');
      if (snapshots.has(file)) {
        return readFileSync(`artifacts/add-match-calendar/prechange-T008/${file}`, 'utf8');
      }
    },
  }],
};
