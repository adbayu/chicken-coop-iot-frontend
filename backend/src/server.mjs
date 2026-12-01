import { resolve } from 'node:path';
import { buildApp } from './app.mjs';
import { openDb } from './db.mjs';

const env = process.env;
const app = buildApp({
  db: await openDb(env.DATABASE_URL ?? (() => { throw new Error('Set DATABASE_URL (mysql://user:pass@host:3306/db)'); })()),
  frontendDir: resolve(env.FRONTEND_DIR ?? '../dist'),
  secureCookies: env.NODE_ENV === 'production',
  trustProxy: env.TRUST_PROXY === 'true',
  logger: true,
});

await app.listen({ port: Number(env.PORT ?? 3000), host: env.HOST ?? '127.0.0.1' });
