import express from 'express';
import cors from 'cors';
import linksRoutes from './routes/links.js';
import redirectRoutes from './routes/redirect.js';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/health', (req, res) => res.json({ ok: true }));

  app.use('/api/links', linksRoutes);
  app.use('/r', redirectRoutes);

  return app;
}
