const { createHash } = require('node:crypto');

function publicBuildCacheVersion(base, environment) {
  const settings = Object.keys(environment)
    .filter((name) => name.startsWith('EXPO_PUBLIC_'))
    .sort()
    .map((name) => [name, environment[name]]);
  return base + '-' + createHash('sha256').update(JSON.stringify(settings)).digest('hex');
}

module.exports = { publicBuildCacheVersion };
