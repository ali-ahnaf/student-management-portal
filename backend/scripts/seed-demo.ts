import dotenv from 'dotenv';
import path from 'path';
import { createDb } from '../src/db';
import { seedDemo } from '../src/util/seed-demo';

dotenv.config({ quiet: true });

// Resolve the DB path the same way backend/src/server.ts does, so seeding
// targets whatever database the app would actually use.
const dbPath = process.env.DB_PATH
  ? path.resolve(__dirname, '..', process.env.DB_PATH)
  : path.join(__dirname, '..', 'data.sqlite');

async function main(): Promise<void> {
  const db = await createDb(dbPath);

  try {
    await seedDemo(db);
    console.log(`Seeded demo data into ${dbPath}`);
  } finally {
    await db.destroy();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
