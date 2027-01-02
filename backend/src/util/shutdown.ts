import type { Server } from 'http';
import type { DataSource } from 'typeorm';

export async function shutdown(
  server: Server,
  db: DataSource,
  exit: (code: number) => void = process.exit,
  timeoutMs = 10_000,
): Promise<void> {
  const timer = setTimeout(() => exit(1), timeoutMs);

  await new Promise<void>((resolve) => server.close(() => resolve()));

  await db.destroy();

  clearTimeout(timer);
  exit(0);
}