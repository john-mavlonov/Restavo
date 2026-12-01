import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { db, initDatabase } from './server/db.ts';
import { getAllowedOrigins, getDomainRoutingConfig } from './server/domains.ts';
import { apiRouter } from './server/routes.ts';

async function startServer() {
  initDatabase();

  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use('/api/admin/blog/upload', express.json({ limit: '35mb' }));
  app.use(express.json({ limit: '4mb' }));

  // Serve generated blog covers & admin-uploaded blog media reliably in both dev and prod
  const publicDir = path.resolve(process.cwd(), 'public');
  app.use('/blog-covers', express.static(path.join(publicDir, 'blog-covers'), { maxAge: '7d' }));
  app.use('/uploads', express.static(path.join(publicDir, 'uploads'), { maxAge: '7d' }));

  // Allowlisted CORS strictly limited to configured platform subdomains (never wildcard on authenticated APIs)
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const allowed = getAllowedOrigins(getDomainRoutingConfig(db));
      if (allowed.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With');
        if (req.method === 'OPTIONS') {
          return res.status(204).end();
        }
      }
    }
    next();
  });

  app.use('/api', apiRouter);

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Production build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RESTAVO server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RESTAVO server:', err);
  process.exit(1);
});
