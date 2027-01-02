import http from 'http';
import { describe, expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import { createDb } from '../../backend/src/db';
import { shutdown } from '../../backend/src/util/shutdown';

describe('shutdown', () => {
  it('closes the server, then the database, then exits with 0', async () => {
    const db = await createDb(':memory:');
    const server = http.createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    const steps: string[] = [];
    server.on('close', () => steps.push('server closed'));
    const destroy = db.destroy.bind(db);
    vi.spyOn(db, 'destroy').mockImplementation(async () => {
      await destroy();
      steps.push('database closed');
    });

    await shutdown(server, db, (code) => steps.push(`exit ${code}`));

    expect(steps).toEqual(['server closed', 'database closed', 'exit 0']);
    expect(server.listening).toBe(false);
    expect(db.isInitialized).toBe(false);
  });

  it('exits with 1 when closing takes longer than the timeout', async () => {
    const server = { close: vi.fn() } as unknown as http.Server;
    const db = { destroy: vi.fn() } as unknown as DataSource;

    const code = await new Promise<number>((resolve) => {
      void shutdown(server, db, resolve, 20);
    });

    expect(code).toBe(1);
    expect(db.destroy).not.toHaveBeenCalled();
  });
});