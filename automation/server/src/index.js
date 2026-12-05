import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './config.js';
import { waitForDb } from './db.js';
import { errorHandler, requireSession } from './middleware.js';
import authRoutes from './routes/auth.js';
import eventRoutes from './routes/events.js';
import appRoutes from './routes/app.js';
import growthRoutes from './routes/growth.js';
import publicRoutes from './routes/public.js';
import v1Routes from './routes/v1.js';
import supportRoutes from './routes/support.js';
import hookRoutes from './routes/hooks.js';
import { startTelegramBot } from './services/telegramBot.js';
import { startScheduler, seedAutomations } from './engine.js';
import { ensureApiKey } from './services/settings.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, '../../client/dist');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

// Security headers. Autopilot is embedded inside the admin panel, so only the
// admin origins may frame it.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', `frame-ancestors 'self' ${config.adminOrigins.join(' ')}`);
  next();
});

// Keep the raw body for webhook signature verification
app.use(express.json({ limit: '1mb', verify: (req, _res, buf) => (req.rawBody = buf) }));

app.get('/api/health', (req, res) => res.json({ success: true, service: 'inkdapper-autopilot', time: new Date() }));
app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/v1', v1Routes);
app.use('/api/app', requireSession, appRoutes, growthRoutes, supportRoutes);
app.use('/api', (req, res) => res.status(404).json({ success: false, message: 'Not found' }));
app.use('/hooks', hookRoutes);
app.use('/', publicRoutes);

// Serve the built dashboard (automation/client/dist)
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
  app.get('*', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(clientDist, 'index.html'));
  });
} else {
  app.get('/', (req, res) =>
    res.send('Autopilot API is running. Build the dashboard with: cd automation/client && npm install && npm run build — or run it in dev mode on port 5175.')
  );
}

app.use(errorHandler);

const start = async () => {
  await waitForDb();
  await ensureApiKey();
  await seedAutomations();
  app.listen(config.port, () => console.log(`[autopilot] listening on http://localhost:${config.port}`));
  await startScheduler();
  startTelegramBot();
};

start().catch((err) => {
  console.error('[autopilot] failed to start:', err);
  process.exit(1);
});

process.on('unhandledRejection', (err) => console.error('[autopilot] unhandled rejection:', err));
