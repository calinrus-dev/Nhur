import { spawnSync } from 'node:child_process';
const result = spawnSync(process.execPath, [process.env.npm_execpath, 'run', 'export:web'], {
  stdio: 'inherit',
  env: { ...process.env, NHUR_RELEASE: 'production' },
});
process.exitCode = result.status ?? 1;
