const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');
const { publicBuildCacheVersion } = require('./public-build-cache.cjs');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Expo inlines public variables in JavaScript. Static HTML and Metro transforms
// must use the same backend, even when another build shares the Metro cache.
config.cacheVersion = publicBuildCacheVersion(config.cacheVersion, process.env);

config.watchFolders = [monorepoRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

module.exports = config;
