import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import type { DataSource } from 'typeorm';
import { createDb } from '../../backend/src/db';
import { createApp } from '../../backend/src/app';

describe('Frontend cache-control headers', () => {
  let db: DataSource;
  let app: Express;
  let frontendDist: string;

  const longCache = 'public, max-age=31536000, immutable';

  beforeAll(async () => {
    frontendDist = fs.mkdtempSync(
      path.join(os.tmpdir(), 'portal-cache-test-')
    );

    fs.mkdirSync(path.join(frontendDist, 'assets'));

    fs.writeFileSync(
      path.join(frontendDist, 'index.html'),
      '<html><body>Student Management Portal</body></html>'
    );

    fs.writeFileSync(
      path.join(frontendDist, 'assets', 'app-Ab12Cd34.js'),
      'console.log("test");'
    );

    fs.writeFileSync(
      path.join(frontendDist, 'assets', 'style-Ab12Cd34.css'),
      'body { margin: 0; }'
    );

    fs.writeFileSync(
      path.join(frontendDist, 'assets', 'config.js'),
      'const config = {};'
    );

    db = await createDb(':memory:');
    app = createApp(db, frontendDist);
  });

  afterAll(async () => {
    try {
      if (db?.isInitialized) {
        await db.destroy();
      }
    } finally {
      if (frontendDist) {
        fs.rmSync(frontendDist, {
          recursive: true,
          force: true,
        });
      }
    }
  });

  it('caches hashed JavaScript assets for one year', async () => {
    const res = await request(app)
      .get('/assets/app-Ab12Cd34.js');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe(longCache);
  });

  it('caches hashed CSS assets for one year', async () => {
    const res = await request(app)
      .get('/assets/style-Ab12Cd34.css');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe(longCache);
  });

  it('uses no-cache for index.html', async () => {
    const res = await request(app).get('/index.html');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('uses no-cache for the root page', async () => {
    const res = await request(app).get('/');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('uses no-cache for frontend fallback routes', async () => {
    const res = await request(app).get('/dashboard');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.text).toContain('Student Management Portal');
  });

  it('does not apply long-term caching to non-hashed assets', async () => {
    const res = await request(app)
      .get('/assets/config.js');

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=0');
  });
});