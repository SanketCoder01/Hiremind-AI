import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { ZodError } from 'zod';
import { config, ROOT } from './config.js';
import { HttpError } from './lib/http.js';
import { status } from './status.js';
import authRoutes from './routes/auth.js';
import candidateRoutes from './routes/candidate.js';
import recruiterRoutes from './routes/recruiter.js';
import { devicesRouter, notificationsRouter, publicRouter } from './routes/common.js';
import messageRoutes from './routes/messages.js';
import adminRoutes from './routes/admin.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Behind a reverse proxy / load balancer (Render, Railway, Nginx…) set TRUST_PROXY=1 so rate
  // limits see each visitor's real IP instead of the proxy's.
  if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

  // Security headers. The Content-Security-Policy matters when this server also serves the
  // built website (production): it allows only this site, Supabase (auth, storage, realtime).
  const sb = config.supabase.url ? new URL(config.supabase.url).origin : '';
  const sbWs = sb.replace(/^http/, 'ws');
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'default-src': ["'self'"],
          'script-src': ["'self'"],
          'style-src': ["'self'", "'unsafe-inline'"],
          'img-src': ["'self'", 'data:', 'blob:', ...(sb ? [sb] : [])],
          'font-src': ["'self'", 'data:'],
          'connect-src': ["'self'", ...(sb ? [sb, sbWs] : [])],
          'frame-ancestors': ["'none'"],
          'object-src': ["'none'"],
          'base-uri': ["'self'"],
          'form-action': ["'self'"],
        },
      },
      strictTransportSecurity: process.env.NODE_ENV === 'production' ? undefined : false,
    })
  );
  // The website plus the Android / iOS app (Capacitor serves the app from these local origins).
  // The API uses bearer tokens (no cookies), so allowing the app's local origins is safe.
  const allowedOrigins = new Set([config.clientUrl, ...config.extraOrigins, 'https://localhost', 'http://localhost', 'capacitor://localhost', 'ionic://localhost']);
  app.use(cors({ origin: (o, cb) => cb(null, !o || allowedOrigins.has(o) ? o || true : false), credentials: false }));
  app.use(express.json({ limit: '1mb' }));

  // Rate limits are counted per signed-in user (hash of their token) and per IP for anonymous
  // requests, so many students on one college Wi-Fi do not share a single limit.
  const who = (req: Request) => {
    const h = req.headers.authorization || '';
    return h.startsWith('Bearer ') ? 'u:' + crypto.createHash('sha256').update(h.slice(7)).digest('hex').slice(0, 32) : 'ip:' + (req.ip || 'unknown');
  };
  const limiter = (windowMs: number, limit: number, message: string) =>
    rateLimit({ windowMs, limit, standardHeaders: 'draft-7', legacyHeaders: false, keyGenerator: who, message: { error: message } });

  // General limit; health and the public config endpoint (polled while the server starts) are exempt.
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 600,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: who,
    skip: (req) => req.path === '/health' || req.path === '/auth/config',
    message: { error: 'Too many requests. Please wait a moment and try again.' },
  });
  app.use('/api', apiLimiter);

  // Tighter limits on expensive or abusable actions.
  const busy = 'You are doing that too often. Please wait a minute and try again.';
  app.post(/^\/api\/recruiter\/jds\/[^/]+\/(match|analyze)$/, limiter(60_000, 20, busy));
  app.post('/api/recruiter/assistant', limiter(60_000, 30, busy));
  app.post(['/api/recruiter/compare', '/api/recruiter/compare/narrative'], limiter(60_000, 30, busy));
  app.post([/^\/api\/recruiter\/candidates\/[^/]+\/verify-links$/, '/api/candidate/verify-links'], limiter(10 * 60_000, 10, 'Links can be checked 10 times per 10 minutes. Please try again later.'));
  app.post(['/api/candidate/resume', '/api/candidate/avatar', '/api/recruiter/jds/upload', '/api/recruiter/avatar'], limiter(10 * 60_000, 30, 'Too many uploads. Please wait a few minutes.'));
  app.post('/api/candidate/resume/autofill/apply', limiter(10 * 60_000, 20, busy));
  app.post(/^\/api\/messages\//, limiter(60_000, 60, 'You are sending messages too quickly. Please slow down.'));
  app.post('/api/contact', rateLimit({ windowMs: 10 * 60_000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many messages. Please try again later.' } }));

  // Until the Supabase connection is ready, explain why instead of failing silently.
  app.use('/api', (req, res, next) => {
    if (status.ready || req.path === '/health') return next();
    res.status(503).json({ error: status.error ? `Server cannot start: ${status.error}` : 'Server is connecting to Supabase… try again in a few seconds.', starting: !status.error });
  });
  app.use('/api', publicRouter);
  app.use('/api/auth', authRoutes);
  app.use('/api/candidate', candidateRoutes);
  app.use('/api/recruiter', recruiterRoutes);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/devices', devicesRouter);
  app.use('/api/messages', messageRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // Serve the built client in production (npm run build in /client).
  const dist = path.resolve(ROOT, '../client/dist');
  if (fs.existsSync(dist)) {
    // Mobile app download: always the latest APK, never cached by the browser.
    app.get('/downloads/hiremind-ai.apk', (_req, res) => {
      const file = path.join(dist, 'downloads', 'hiremind-ai.apk');
      if (!fs.existsSync(file)) return res.status(404).json({ error: 'The Android app is not available yet' });
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.download(file, 'HiremindAI.apk');
    });
    app.get('/downloads/app.json', (_req, res, next) => {
      res.setHeader('Cache-Control', 'no-cache');
      next();
    });
    app.use(express.static(dist));
    app.get(/^\/(?!api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      const fields: Record<string, string> = {};
      for (const i of err.issues) fields[i.path.join('.') || '_'] = i.message;
      return res.status(400).json({ error: err.issues[0]?.message || 'Invalid input', fields });
    }
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });
    if (err?.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'File is too large' });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON body' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
  });
  return app;
}
