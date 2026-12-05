import { resolve } from 'node:path';
import { buildApp } from './app.js';
import { openDb } from './db.js';
import { startAutomation } from './automation.js';
const env = process.env;
const db = await openDb(env.DATABASE_URL ?? (() => { throw new Error('Set DATABASE_URL (mysql://user:pass@host:3306/db)'); })());
const app = buildApp({
    db,
    frontendDir: resolve(env.FRONTEND_DIR ?? '../dist'),
    secureCookies: env.NODE_ENV === 'production',
    trustProxy: env.TRUST_PROXY === 'true',
    logger: true,
});
// Peringatan offline dan jadwal lampu. Satu proses server saja yang menjalankannya.
const stopAutomation = env.AUTOMATION === 'off' ? () => { } : startAutomation(db, (error) => app.log.error(error));
for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
        stopAutomation();
        app.close().then(() => process.exit(0), (error) => { app.log.error(error); process.exit(1); });
    });
}
await app.listen({ port: Number(env.PORT ?? 3000), host: env.HOST ?? '127.0.0.1' });
