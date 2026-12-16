import http from 'http';
import app from './app.js';
import { env } from './config/environment.js';
import { testConnection } from './config/database.js';
import { attachRealtime } from './services/realtimeService.js';

const server = http.createServer(app);

async function startServer() {
  try {
    await testConnection();
    console.log(`Connected to Oracle Database (${env.oracle.connectString}).`);
  } catch (err) {
    console.error(
      'Oracle unavailable. Check listener, service name and credentials with npm run db:check.',
      err.message
    );
    process.exitCode = 1;
    return;
  }

  attachRealtime(server);
  server.listen(env.port, () => {
    console.log(`Cozykin Stays backend running on http://localhost:${env.port}`);
  });
}

startServer();
