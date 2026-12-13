import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { ensurePostgresRunning, stopEmbeddedPostgres } from './db/postgres.js';
import { seedDatabase } from './db/seed.js';
import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import tenderRoutes from './routes/tenders.js';
import vendorRoutes from './routes/vendors.js';
import bidRoutes from './routes/bids.js';
import verificationRoutes from './routes/verification.js';
import reportRoutes from './routes/reports.js';
import adminRoutes from './routes/admin.js';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    })
  );
  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
      credentials: true,
    })
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(morgan('dev'));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'GeMVerify AI API', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/tenders', tenderRoutes);
  app.use('/api/vendors', vendorRoutes);
  app.use('/api/bids', bidRoutes);
  app.use('/api/verification', verificationRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/admin', adminRoutes);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[Unhandled Error]', err);
    res.status(400).json({ error: err.message || 'Unexpected server error' });
  });

  return app;
}

async function start() {
  await ensurePostgresRunning();
  await seedDatabase();

  const port = Number(process.env.PORT || 4000);
  const app = createApp();
  const server = app.listen(port, () => {
    console.log(`[Server] GeMVerify AI API running on http://localhost:${port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await stopEmbeddedPostgres();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

const isMain = process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js');
if (isMain) {
  start().catch((err) => {
    console.error('[Startup Error]', err);
    process.exit(1);
  });
}
