import express from 'express';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import app from './app.js';
import { env } from './config/environment.js';
import { testConnection } from './config/database.js';
import { attachRealtime } from './services/realtimeService.js';

export function createDemoServer(
  root = fileURLToPath(new URL('../Frontend/dist/', import.meta.url))
) {
  const index = resolve(root, 'index.html');
  if (!existsSync(index)) throw Error('Build Frontend before starting the demo.');
  const site = express();
  site.disable('x-powered-by');
  if (process.env.RENDER === 'true' || process.env.TRUST_PROXY === 'true')
    app.set('trust proxy', 1);
  site.use((req, res, next) => {
    if (/^\/(api|uploads|socket\.io)(\/|$)/i.test(req.path)) return app(req, res);
    next();
  });
  site.use(express.static(root, { index: false }));
  site.get('*', (req, res, next) => {
    if (!req.accepts('html') || req.path.startsWith('/assets/')) return next();
    res.sendFile(index);
  });
  const server = http.createServer(site);
  attachRealtime(server);
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.env.RENDER === 'true' && !process.env.FRONTEND_URL)
    throw Error('Set FRONTEND_URL to the public HTTPS origin.');
  await testConnection();
  createDemoServer().listen(env.port, '0.0.0.0', () => {
    console.log('Cozykin Stays is running at ' + env.frontendUrl + '. Keep this window open.');
  });
}
