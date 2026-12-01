import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { fail } from './db.mjs';
import authRoutes from './routes/auth.mjs';
import adminRoutes from './routes/admin.mjs';
import coopRoutes from './routes/coop.mjs';
import deviceRoutes from './routes/device.mjs';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// CSRF: request browser non-GET harus dari origin yang sama (cookie juga SameSite=Lax).
function originGuard(request, reply, done) {
  const origin = request.headers.origin;
  if (!origin || SAFE_METHODS.has(request.method) || request.url.startsWith('/api/v1/device/')) return done();
  let host = null;
  try { host = new URL(origin).host; } catch { /* Origin: null atau rusak */ }
  done(host === request.headers.host ? undefined : fail(403, 'bad_origin', 'Origin tidak diizinkan'));
}

export function buildApp({ db, frontendDir = null, secureCookies = false, logger = false, trustProxy = false }) {
  const app = Fastify({ logger, trustProxy, bodyLimit: 64 * 1024 });
  app.decorate('db', db);
  app.decorate('secureCookies', secureCookies);
  app.decorate('loginFails', new Map());
  app.addHook('onClose', async () => { if (db.close && !app.keepDbOpen) await db.close(); });

  app.setErrorHandler((error, request, reply) => {
    const status = error.validation ? 400 : (error.statusCode ?? 500);
    if (status >= 500) request.log.error(error);
    reply.code(status).send({ error: {
      code: error.validation ? 'validation' : status >= 500 ? 'internal' : (error.code ?? 'error'),
      message: status >= 500 ? 'Terjadi kesalahan server' : error.message,
    } });
  });

  app.register(cookie);
  app.addHook('onRequest', originGuard);
  app.get('/api/v1/health', async () => ({ ok: true }));
  for (const routes of [authRoutes, adminRoutes, coopRoutes, deviceRoutes]) {
    app.register(routes, { prefix: '/api/v1' });
  }
  if (frontendDir && existsSync(frontendDir)) app.register(fastifyStatic, { root: frontendDir });
  return app;
}
