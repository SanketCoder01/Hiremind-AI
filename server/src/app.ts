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
import { notificationsRouter, publicRouter } from './routes/common.js';
import messageRoutes from './routes/messages.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: config.clientUrl, credentials: false }));
  app.use(express.json({ limit: '1mb' }));

  // Sign-in / sign-up are rate-limited by Supabase Auth itself. Here we only guard against abuse with a
  // generous per-IP limit; health and the public config endpoint (polled while the server starts) are exempt.
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 600,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => req.path === '/health' || req.path === '/auth/config',
    message: { error: 'Too many requests. Please wait a moment and try again.' },
  });
  app.use('/api', apiLimiter);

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
  app.use('/api/messages', messageRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // Serve the built client in production (npm run build in /client).
  const dist = path.resolve(ROOT, '../client/dist');
  if (fs.existsSync(dist)) {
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
