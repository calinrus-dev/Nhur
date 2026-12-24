/** Chunked, atomic storage: the manifest changes only after all new chunks exist. */
export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
interface Manifest {
  generation: string;
  count: number;
}
export function createSecureSessionStore(
  secure: KeyValueStorage,
  legacy: KeyValueStorage,
  uuid: () => string,
): KeyValueStorage {
  const keyFor = (key: string) =>
    'nhur.auth.' + key.replace(/[^a-zA-Z0-9_.-]/g, '_');
  const parse = (raw: string | null): Manifest | null => {
    if (raw === null) return null;
    const m: unknown = JSON.parse(raw);
    if (
      !m ||
      typeof m !== 'object' ||
      !('generation' in m) ||
      typeof m.generation !== 'string' ||
      !/^[a-zA-Z0-9-]+$/.test(m.generation) ||
      !('count' in m) ||
      typeof m.count !== 'number' ||
      !Number.isInteger(m.count) ||
      m.count < 0 ||
      m.count > 256
    )
      throw new Error('Invalid secure manifest');
    return m as Manifest;
  };
  async function clean(base: string, m: Manifest | null) {
    if (m)
      await Promise.all(
        Array.from({ length: m.count }, (_, i) =>
          secure.removeItem(base + '.' + m.generation + '.' + i),
        ),
      );
  }
  async function write(key: string, value: string | null) {
    const base = keyFor(key),
      prior = parse(await secure.getItem(base)),
      encoded = value === null ? '' : encodeURIComponent(value);
    const count = Math.ceil(encoded.length / 1800);
    if (count > 256) throw new Error('Session exceeds secure storage limit');
    const next = { generation: uuid(), count };
    for (let i = 0; i < count; i++)
      await secure.setItem(
        base + '.' + next.generation + '.' + i,
        encoded.slice(i * 1800, (i + 1) * 1800),
      );
    await secure.setItem(base, JSON.stringify(next));
    // Cleanup is best effort after commit; failures must not resurrect legacy credentials.
    await legacy.removeItem(key).catch(() => {});
    await clean(base, prior).catch(() => {});
  }
  return {
    getItem: async (key) => {
      const base = keyFor(key),
        manifest = parse(await secure.getItem(base));
      if (!manifest) {
        const old = await legacy.getItem(key);
        if (old !== null) await write(key, old);
        return old;
      }
      if (manifest.count === 0) return null;
      const parts = await Promise.all(
        Array.from({ length: manifest.count }, (_, i) =>
          secure.getItem(base + '.' + manifest.generation + '.' + i),
        ),
      );
      if (parts.some((p) => p === null))
        throw new Error('Incomplete secure session; no plaintext fallback');
      return decodeURIComponent(parts.join(''));
    },
    setItem: (key, value) => write(key, value),
    removeItem: (key) => write(key, null),
  };
}
