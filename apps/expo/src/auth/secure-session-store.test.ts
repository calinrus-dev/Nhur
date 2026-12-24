import {
  createSecureSessionStore,
  type KeyValueStorage,
} from './secure-session-store';
function memory() {
  const values = new Map<string, string>();
  return {
    values,
    getItem: jest.fn(async (k: string) => values.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => {
      values.set(k, v);
    }),
    removeItem: jest.fn(async (k: string) => {
      values.delete(k);
    }),
  };
}
function setup() {
  let id = 0;
  const secure = memory(),
    legacy = memory();
  const store = createSecureSessionStore(secure, legacy, () => String(++id));
  return { secure, legacy, store };
}
it('migrates legacy tokens only after secure commit and supports long Unicode sessions', async () => {
  const { store, secure, legacy } = setup(),
    value = 'á🙂'.repeat(1800);
  legacy.values.set('token', value);
  expect(await store.getItem('token')).toBe(value);
  expect(legacy.values.has('token')).toBe(false);
  expect([...secure.values.values()].every((v) => v.length <= 1800)).toBe(true);
  expect(await store.getItem('token')).toBe(value);
});
it('preserves prior credentials if a chunk fails before manifest commit', async () => {
  const { store, secure } = setup();
  await store.setItem('token', 'old');
  secure.setItem.mockRejectedValueOnce(new Error('locked'));
  await expect(store.setItem('token', 'new')).rejects.toThrow();
  expect(await store.getItem('token')).toBe('old');
});
it('never falls back to plaintext when secure data is corrupt or when signed out', async () => {
  const { store, secure, legacy } = setup();
  await store.setItem('token', 'value');
  secure.values.delete('nhur.auth.token.1.0');
  legacy.values.set('token', 'stale');
  await expect(store.getItem('token')).rejects.toThrow('Incomplete');
  await store.removeItem('token');
  legacy.values.set('token', 'stale');
  expect(await store.getItem('token')).toBe(null);
});
it('keeps legacy data when secure migration is unavailable', async () => {
  const legacy = memory();
  legacy.values.set('token', 'legacy');
  const secure: KeyValueStorage = {
    ...memory(),
    setItem: async () => {
      throw new Error('unavailable');
    },
  };
  const store = createSecureSessionStore(secure, legacy, () => '1');
  await expect(store.getItem('token')).rejects.toThrow();
  expect(legacy.values.get('token')).toBe('legacy');
});
