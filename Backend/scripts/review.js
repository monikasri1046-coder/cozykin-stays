// Serve prebuilt clients for a local college presentation, with no network downloads.
import express from 'express';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import { env } from '../config/environment.js';
import { testConnection, closePool } from '../config/database.js';
import { attachRealtime } from '../services/realtimeService.js';
import app from '../app.js';

const clients = [
  ['Frontend', 5173],
  ['Mobile', 8081],
];
const servers = [];
try {
  if (
    process.env.NODE_ENV !== 'development' ||
    env.port !== 5000 ||
    env.frontendUrl !== 'http://localhost:5173'
  ) {
    throw Error('Use development settings, API port 5000 and FRONTEND_URL=http://localhost:5173');
  }
  for (const [name] of clients) {
    if (!existsSync(resolve('..', name, 'dist', 'index.html')))
      throw Error('Missing build for ' + name + '. Run npm run review:build first.');
  }
  await testConnection();
  const api = createServer(app);
  attachRealtime(api);
  servers.push([api, 5000, 'Oracle API']);
  for (const [name, port] of clients) {
    const client = express();
    const dir = resolve('..', name, 'dist');
    client.use(express.static(dir));
    client.use((req, res) => res.sendFile(resolve(dir, 'index.html')));
    servers.push([createServer(client), port, name]);
  }
  for (const [server, port, name] of servers) {
    await new Promise((ok, fail) => {
      server.once('error', fail);
      server.listen(port, 'localhost', ok);
    });
    console.log(name + '  http://localhost:' + port);
  }
  console.log('Press Ctrl+C to stop all three local services.');
} catch (error) {
  console.error(
    error.code === 'EADDRINUSE'
      ? 'Port ' +
          error.port +
          ' is busy. Stop the existing development servers before starting review mode.'
      : error.message
  );
  for (const [server] of servers) if (server.listening) server.close();
  await closePool();
  process.exitCode = 1;
}
