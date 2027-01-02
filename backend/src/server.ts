import './env';
import path from 'path';
import { createDb } from './db';
import { createApp } from './app';
import { shutdown } from './util/shutdown';

const dbPath = process.env.DB_PATH
  ? path.resolve(__dirname, '..', process.env.DB_PATH)
  : path.join(__dirname, '..', 'data.sqlite');

async function main(): Promise<void> {
  const db = await createDb(dbPath);
  const app = createApp(db);
  const port = process.env.PORT || 4000;

  const server = app.listen(Number(port), '127.0.0.1', () => console.log(`API listening on ${port}`));

  process.once('SIGINT', () => void shutdown(server, db));
  process.once('SIGTERM', () => void shutdown(server, db));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});