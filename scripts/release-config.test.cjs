const { Buffer } = require('node:buffer');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const configure = require('../apps/expo/app.config');

const url = 'https://project.example';
const publicKey = 'sb_publishable_test-key';
const jwt = (role) => ['test', Buffer.from(JSON.stringify({ role })).toString('base64url'), 'test'].join('.');
function evaluate(endpoint, key, release = false, overrides = {}) {
  const env = {
    ...process.env,
    EXPO_PUBLIC_SUPABASE_URL: endpoint ?? '',
    EXPO_PUBLIC_SUPABASE_ANON_KEY: key ?? '',
    EAS_BUILD_PROFILE: '',
    NHUR_RELEASE: release ? 'production' : '',
    NHUR_PRODUCTION_SUPABASE_ORIGIN: url,
    NHUR_PRODUCTION_SUPABASE_PLAN: 'free',
    EXPO_PUBLIC_ENABLE_REALTIME: '',
    EXPO_PUBLIC_ENABLE_ANALYTICS: '',
    EXPO_PUBLIC_ENABLE_CRASH_REPORTING: '',
    ...overrides,
  };
  const previous = process.env;
  process.env = env;
  try {
    return configure({ config: { name: 'Nhur' } });
  } finally {
    process.env = previous;
  }
}
test('local demo can boot without a backend', () => assert.equal(evaluate().name, 'Nhur'));
test('production needs a backend', () => assert.throws(() => evaluate('', '', true)));
test('production accepts a public key', () => assert.equal(evaluate(url, publicKey, true).name, 'Nhur'));
test('legacy anonymous keys remain supported', () => assert.equal(evaluate(url, jwt('anon'), true).name, 'Nhur'));
for (const key of ['sb_secret_test', jwt('service_role'), 'incomplete.jwt.']) {
  test('build rejects a non-public key ' + key.slice(0, 6), () => assert.throws(() => evaluate(url, key)));
}
test('loopback works in local development', () => assert.equal(evaluate('http://localhost:54321', publicKey).name, 'Nhur'));
test('production rejects loopback', () => assert.throws(() => evaluate('http://localhost:54321', publicKey, true)));

test('production rejects an origin different from its configured project', () => {
  assert.throws(() => evaluate('https://staging.example', publicKey, true), /origen exacto/);
});
test('production rejects a deployment without an explicit cost-controlled plan', () => {
  assert.throws(() => evaluate(url, publicKey, true, { NHUR_PRODUCTION_SUPABASE_PLAN: '' }), /plan comprobado/);
  assert.throws(() => evaluate(url, publicKey, true, { NHUR_PRODUCTION_SUPABASE_PLAN: 'pro' }), /plan comprobado/);
  assert.equal(evaluate(url, publicKey, true, { NHUR_PRODUCTION_SUPABASE_PLAN: 'pro-with-spend-cap' }).name, 'Nhur');
});
test('production blocks unbudgeted runtime integrations', () => {
  for (const flag of ['EXPO_PUBLIC_ENABLE_REALTIME', 'EXPO_PUBLIC_ENABLE_ANALYTICS', 'EXPO_PUBLIC_ENABLE_CRASH_REPORTING']) {
    assert.throws(() => evaluate(url, publicKey, true, { [flag]: 'true' }), /desactivados/);
  }
});

test('Android takes the file of Firebase only when it is there', () => {
  assert.equal(evaluate('', '', false, { GOOGLE_SERVICES_JSON: '/nowhere.json' }).android, undefined);
  const file = require.resolve('../package.json');
  assert.equal(evaluate('', '', false, { GOOGLE_SERVICES_JSON: file }).android.googleServicesFile, file);
});

test('Expo Router decodes public links through its supported CommonJS API', () => {
  const query = require('query-string');
  const parameters = query.parse('space=Rol%20y%20aventuras&inter%C3%A9s=ilustraci%C3%B3n');
  assert.equal(parameters.space, 'Rol y aventuras');
  assert.equal(parameters.interés, 'ilustración');
});

test('Metro isolates transformed modules by public build environment', () => {
  const { publicBuildCacheVersion } = require('../apps/expo/public-build-cache.cjs');
  const version = (env) => publicBuildCacheVersion('base', env);
  const service = { EXPO_PUBLIC_SUPABASE_URL: 'https://project.example' };
  assert.notEqual(version({}), version(service));
  assert.notEqual(version(service), version({ ...service, EXPO_PUBLIC_AUTH_PROVIDERS: 'google' }));
  assert.equal(version(service), version({ ...service, CI: '1' }));
});
