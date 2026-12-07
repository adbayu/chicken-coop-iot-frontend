import Fastify, { type FastifyError, type FastifyReply, type FastifyRequest, type HookHandlerDoneFunction } from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fail, type Db } from './db.js';
import type {} from './types.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import coopRoutes from './routes/coop.js';
import deviceRoutes from './routes/device.js';
import eggRoutes from './routes/eggs.js';
import financeRoutes from './routes/finance.js';

// URL halaman aplikasi React (tanpa .html); *.html lama dialihkan oleh klien.
const PAGE_URLS = ['/login', '/signup', '/app', '/app/*', '/admin', '/admin/*', '/kandang', '/telur', '/landing.html', '/admin.html', '/kandang.html', '/eggs.html'];

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// CSRF: request browser non-GET harus dari origin yang sama (cookie juga SameSite=Lax).
function originGuard(request: FastifyRequest, _reply: FastifyReply, done: HookHandlerDoneFunction) {
  const origin = request.headers.origin;
  if (!origin || SAFE_METHODS.has(request.method) || request.url.startsWith('/api/v1/device/')) return done();
  let host = null;
  try { host = new URL(origin).host; } catch { /* Origin: null atau rusak */ }
  done(host === request.headers.host ? undefined : fail(403, 'bad_origin', 'Origin tidak diizinkan'));
}

// Font Google dan WASM dotLottie adalah satu-satunya pengecualian dari 'self'.
const CSP = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'",
].join('; ');

interface AppOptions { db: Db; frontendDir?: string | null; secureCookies?: boolean; logger?: boolean; trustProxy?: boolean }

export function buildApp({ db, frontendDir = null, secureCookies = false, logger = false, trustProxy = false }: AppOptions) {
  const app = Fastify({ logger, trustProxy, bodyLimit: 64 * 1024 });
  app.decorate('db', db);
  app.decorate('secureCookies', secureCookies);
  app.decorate('loginFails', new Map());
  app.addHook('onClose', async () => { if (db.close && !app.keepDbOpen) await db.close(); });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    const status = error.validation ? 400 : (error.statusCode ?? 500);
    if (status >= 500) request.log.error(error);
    reply.code(status).send({ error: {
      code: error.validation ? 'validation' : status >= 500 ? 'internal' : (error.code ?? 'error'),
      message: status >= 500 ? 'Terjadi kesalahan server' : error.message,
    } });
  });

  app.register(cookie);
  app.addHook('onSend', async (request, reply) => {
    reply.headers({
      'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'x-frame-options': 'SAMEORIGIN',
      'referrer-policy': 'strict-origin-when-cross-origin',
    });
    if (secureCookies) reply.header('strict-transport-security', 'max-age=31536000');
    if (request.url.startsWith('/api/')) reply.header('cache-control', 'no-store');
  });
  app.addHook('onRequest', originGuard);
  app.get('/api/v1/health', async () => ({ ok: true }));
  for (const routes of [authRoutes, adminRoutes, coopRoutes, eggRoutes, financeRoutes, deviceRoutes]) {
    app.register(routes, { prefix: '/api/v1' });
  }
  if (frontendDir && existsSync(frontendDir)) app.register(fastifyStatic, {
    root: frontendDir,
    cacheControl: false,
    // berkas di assets/ bernama dengan hash isi, aman di-cache selamanya; sisanya selalu divalidasi ulang
    setHeaders: (reply, path) => {
      const hashed = path.startsWith(join(frontendDir, 'assets') + sep);
      reply.header('cache-control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });
  if (frontendDir && existsSync(frontendDir)) app.after(() => {
    for (const url of PAGE_URLS) app.get(url, (_request, reply) => reply.sendFile('index.html'));
  });
  return app;
}
