import { spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
const retryable = new Set([
  'E503',
  'E502',
  'E504',
  'ECONNRESET',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ENOTFOUND',
  'ECONNREFUSED',
]);
const npmPath = process.env.npm_execpath;
if (!npmPath) throw new Error('Run with npm run audit:ci');
for (let attempt = 1; attempt <= 3; attempt++) {
  const result = spawnSync(
    process.execPath,
    [npmPath, 'audit', '--json', '--audit-level=high'],
    { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
  );
  let report;
  try {
    report = JSON.parse(result.stdout);
  } catch {
    report = null;
  }
  const code = report?.error?.code ?? result.error?.code;
  if (retryable.has(code) && attempt < 3) {
    console.warn(
      'npm audit registry unavailable (' +
        code +
        '). Retrying ' +
        attempt +
        '/2.',
    );
    await delay(attempt * 1000);
    continue;
  }
  if (report?.metadata?.vulnerabilities) {
    console.log('npm audit:', JSON.stringify(report.metadata.vulnerabilities));
    for (const [name, item] of Object.entries(report.vulnerabilities ?? {}))
      if (item.severity === 'high' || item.severity === 'critical')
        console.error(name + ': ' + item.severity);
  } else
    console.error(
      'npm audit could not complete: ' + (code ?? 'invalid registry response'),
    );
  process.exitCode =
    result.status === 0 && report?.metadata?.vulnerabilities ? 0 : 1;
  break;
}
