import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { config, isProd } from './config.js';
import { AppError } from './util.js';
import { makeSessions, apiLimiter } from './security.js';
import { userRouter } from './routes/user.js';
import { adminRouter } from './routes/admin.js';

export function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", 'https://fonts.googleapis.com', "'unsafe-inline'"],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'], imgSrc: ["'self'", 'data:'], connectSrc: ["'self'"],
        frameAncestors: ["'none'"], objectSrc: ["'none'"], baseUri: ["'self'"], formAction: ["'self'"],
        upgradeInsecureRequests: isProd ? [] : null,
      },
    },
  }));
  app.get('/healthz', (_req, res) => res.json({ ok: true }));
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use('/api', express.json({ limit: '20kb' }));
  app.use('/api', apiLimiter);

  const { userSession, adminSession } = makeSessions(db);
  app.use('/api/admin', adminSession, adminRouter(db));
  app.use('/api', userSession, userRouter(db));
  app.use('/api', (_req, _res, next) => next(new AppError(404, 'ไม่พบ API', 'NOT_FOUND')));

  const dist = path.resolve('web', 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof AppError) return res.status(err.status).json({ error: err.message, code: err.code });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'ข้อมูลไม่ถูกต้อง' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'ข้อมูลใหญ่เกินไป' });
    if (/CHECK constraint failed/.test(err.message)) return res.status(400).json({ error: 'ยอดเงินไม่เพียงพอ', code: 'INSUFFICIENT_FUNDS' });
    console.error('[error]', req.method, req.path, err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในระบบ กรุณาลองใหม่' });
  });
  return app;
}
