import express from 'express';
import cors from 'cors';
import linksRoutes from './routes/links.js';
import redirectRoutes from './routes/redirect.js';

// Creates and configures the Express app. Kept minimal so tests can mount
// the app directly if needed. Routes:
// - GET /health
// - /api/links -> links API (create/list/get/patch/delete)
// - /r -> redirect endpoint for short links
export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/health', (req, res) => res.json({ ok: true }));

  app.use('/api/links', linksRoutes);
  app.use('/r', redirectRoutes);

  return app;
}
