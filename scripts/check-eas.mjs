import { readFileSync } from 'node:fs';

const { expo } = JSON.parse(readFileSync(new URL('../apps/expo/app.json', import.meta.url), 'utf8'));
const missing = [];
if (!process.env.EXPO_TOKEN) missing.push('GitHub repository secret EXPO_TOKEN');
if (!/^\d+\.\d+\.\d+$/.test(process.env.EAS_CLI_VERSION ?? '')) {
  missing.push('GitHub variable EAS_CLI_VERSION (a reviewed exact version)');
}
if (!expo.owner) missing.push('expo.owner (your verified Expo account)');
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(expo.extra?.eas?.projectId ?? '')) {
  missing.push('expo.extra.eas.projectId (link Nhur using EAS init)');
}
if (!expo.ios?.bundleIdentifier) missing.push('expo.ios.bundleIdentifier');
if (!expo.android?.package) missing.push('expo.android.package');
if (missing.length) {
  console.error('Complete the setup in docs/CI_CD.md:\n- ' + missing.join('\n- '));
  process.exitCode = 1;
} else {
  console.log('EAS project metadata and CI configuration are present.');
}
