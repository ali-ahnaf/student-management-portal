import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionData } from 'express-session';
import type { DataSource } from 'typeorm';
import { createDb } from '../../backend/src/db';
import { SqliteSessionStore } from '../../backend/src/util/session-store';

const NOW = 1_800_000_000_000;
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

let db: DataSource;
let store: SqliteSessionStore;

beforeAll(async () => {
  db = await createDb(':memory:');
  store = new SqliteSessionStore(db);
});

beforeEach(async () => {
  await db.query('DELETE FROM auth_sessions');
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await db.destroy();
});

function session(expires?: number, user_id = 1): SessionData {
  return {
    cookie: { originalMaxAge: null, expires: expires === undefined ? undefined : new Date(expires) },
    user_id,
  };
}

function get(sid: string) {
  return new Promise<SessionData | null | undefined>((resolve, reject) => {
    store.get(sid, (err, value) => (err ? reject(err) : resolve(value)));
  });
}

function run(method: 'set' | 'touch', sid: string, sess: SessionData) {
  return new Promise<void>((resolve, reject) => {
    store[method](sid, sess, (err) => (err ? reject(err) : resolve()));
  });
}

function destroy(sid: string) {
  return new Promise<void>((resolve, reject) => {
    store.destroy(sid, (err) => (err ? reject(err) : resolve()));
  });
}

function rows(): Promise<{ sid: string; expires_at: number }[]> {
  return db.query('SELECT sid, expires_at FROM auth_sessions ORDER BY sid');
}

describe('get', () => {
  it('returns null for an unknown sid', async () => {
    expect(await get('missing')).toBeNull();
  });

  it('returns null once the session has expired, including at the exact expiry time', async () => {
    await run('set', 'a', session(NOW + HOUR));
    vi.mocked(Date.now).mockReturnValue(NOW + HOUR);

    expect(await get('a')).toBeNull();
  });

  it('passes a query error to the callback', async () => {
    vi.spyOn(db, 'query').mockRejectedValueOnce(new Error('db down'));

    await expect(get('a')).rejects.toThrow('db down');
  });

  it('passes a JSON parse error to the callback', async () => {
    await db.query('INSERT INTO auth_sessions (sid, data, expires_at) VALUES (?, ?, ?)', ['a', 'not json', NOW + HOUR]);

    await expect(get('a')).rejects.toThrow(SyntaxError);
  });
});

describe('set', () => {
  it('stores a session that get can read back', async () => {
    await run('set', 'a', session(NOW + HOUR, 7));

    expect(await get('a')).toMatchObject({ user_id: 7 });
    expect(await rows()).toEqual([{ sid: 'a', expires_at: NOW + HOUR }]);
  });

  it('overwrites an existing sid', async () => {
    await run('set', 'a', session(NOW + HOUR, 1));
    await run('set', 'a', session(NOW + DAY, 2));

    expect(await get('a')).toMatchObject({ user_id: 2 });
    expect(await rows()).toEqual([{ sid: 'a', expires_at: NOW + DAY }]);
  });

  it('expires after one day when the cookie has no expiry', async () => {
    await run('set', 'a', session());

    expect(await rows()).toEqual([{ sid: 'a', expires_at: NOW + DAY }]);
  });

  it('passes a query error to the callback', async () => {
    vi.spyOn(db, 'query').mockRejectedValueOnce(new Error('db down'));

    await expect(run('set', 'a', session(NOW + HOUR))).rejects.toThrow('db down');
  });
});

describe('expiry sweep', () => {
  it('removes expired rows on set and keeps live ones', async () => {
    await run('set', 'old', session(NOW + HOUR));
    await run('set', 'live', session(NOW + DAY));
    vi.mocked(Date.now).mockReturnValue(NOW + HOUR);

    await run('set', 'new', session(NOW + DAY));

    expect((await rows()).map((row) => row.sid)).toEqual(['live', 'new']);
  });
});

describe('touch', () => {
  it('moves the expiry without changing the data', async () => {
    await run('set', 'a', session(NOW + HOUR, 1));
    await run('touch', 'a', session(NOW + DAY, 2));

    expect(await rows()).toEqual([{ sid: 'a', expires_at: NOW + DAY }]);
    expect(await get('a')).toMatchObject({ user_id: 1 });
  });

  it('does not create a missing session', async () => {
    await run('touch', 'missing', session(NOW + HOUR));

    expect(await rows()).toEqual([]);
  });

  it('passes a query error to the callback', async () => {
    vi.spyOn(db, 'query').mockRejectedValueOnce(new Error('db down'));

    await expect(run('touch', 'a', session(NOW + HOUR))).rejects.toThrow('db down');
  });
});

describe('destroy', () => {
  it('removes only the given session', async () => {
    await run('set', 'a', session(NOW + HOUR));
    await run('set', 'b', session(NOW + HOUR));
    await destroy('a');

    expect((await rows()).map((row) => row.sid)).toEqual(['b']);
  });

  it('succeeds for an unknown sid', async () => {
    await expect(destroy('missing')).resolves.toBeUndefined();
  });

  it('passes a query error to the callback', async () => {
    vi.spyOn(db, 'query').mockRejectedValueOnce(new Error('db down'));

    await expect(destroy('a')).rejects.toThrow('db down');
  });
});
