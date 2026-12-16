import { existsSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { resolve } from 'node:path';

const local = resolve('.expo/usb/platform-tools/adb.exe');
const adb = (...args) =>
  execFileSync(existsSync(local) ? local : 'adb', args, { encoding: 'utf8' }).trim();
let metroProcess;
try {
  const devices = adb('devices')
    .split(/\r?\n/)
    .filter((line) => /\sdevice$/.test(line));
  if (devices.length !== 1)
    throw Error(
      'Connect one Android phone by USB, enable USB debugging and approve this laptop on the phone.'
    );
  const api = await fetch('http://127.0.0.1:5000/api/ready', {
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  if (!api?.ok || !(await api.json()).data?.ready)
    throw Error(
      'Start the Oracle backend first. From the project root run npm --prefix Backend start.'
    );
  const status = () =>
    fetch('http://127.0.0.1:8081/status', { signal: AbortSignal.timeout(5000) })
      .then((r) => r.text())
      .catch(() => null);
  let response = await status();
  if (response === null) {
    console.log('Starting Expo on port 8081. Keep this terminal open.');
    metroProcess = spawn(
      process.execPath,
      [resolve('node_modules/expo/bin/cli'), 'start', '--localhost', '--max-workers', '2', '--go', '--port', '8081'],
      {
        stdio: 'inherit',
        env: {
          ...process.env,
          EXPO_OFFLINE: '1',
          EXPO_PUBLIC_API_URL: 'http://127.0.0.1:5000',
          REACT_NATIVE_PACKAGER_HOSTNAME: '127.0.0.1',
        },
      }
    );
    const deadline = Date.now() + 300000;
    while (response === null && metroProcess.exitCode === null && Date.now() < deadline) {
      await delay(1000);
      response = await status();
    }
  }
  if (!response?.includes('packager-status:running'))
    throw Error('Metro unavailable. Check port 8081 and the Expo output above.');
  const { createServer, request } = await import('node:http');
  const { connect } = await import('node:net');
  const base = 'http://127.0.0.1:8081';
  console.log('Preparing Android bundle before starting Expo Go...');
  const manifest = await (
    await fetch(base, {
      headers: { 'expo-platform': 'android', accept: 'application/expo+json' },
    })
  ).json();
  const asset = new URL(manifest.launchAsset.url);
  if (asset.origin !== base) throw Error('Restart Expo in LAN mode without a custom hostname.');
  const result = await fetch(asset);
  if (!result.ok) throw Error('Android compilation failed. Check the Metro terminal.');
  const bundle = Buffer.from(await result.arrayBuffer());
  const server = createServer((req, res) => {
    const path = new URL(req.url, base);
    if (req.method === 'GET' && path.pathname === '/') {
      console.log('Serving prepared Expo manifest');
      res.writeHead(200, {
        'Content-Type': 'application/expo+json',
        'expo-protocol-version': '1',
        'expo-sfv-version': '0',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify(manifest));
      return;
    }
    if (req.method === 'GET' && path.pathname === asset.pathname && path.search === asset.search) {
      console.log('Serving prepared Android bundle', bundle.length);
      res.writeHead(200, {
        'Content-Type': result.headers.get('content-type') || 'application/javascript',
        'Content-Length': bundle.length,
        'Cache-Control': 'no-store',
      });
      res.end(bundle);
      return;
    }
    console.log('Metro', path.pathname.slice(0, 60));
    const upstream = request(
      {
        hostname: '127.0.0.1',
        port: 8081,
        path: req.url,
        method: req.method,
        headers: req.headers,
      },
      (reply) => {
        res.writeHead(reply.statusCode, reply.headers);
        reply.pipe(res);
      }
    );
    upstream.on('error', () => res.destroy());
    req.pipe(upstream);
  });
  server.on('upgrade', (req, socket, head) => {
    const remote = connect(8081, '127.0.0.1', () => {
      remote.write(
        req.method +
          ' ' +
          req.url +
          ' HTTP/1.1\r\n' +
          Object.entries(req.headers)
            .map(([k, v]) => k + ': ' + v)
            .join('\r\n') +
          '\r\n\r\n'
      );
      remote.write(head);
      socket.pipe(remote).pipe(socket);
    });
    remote.on('error', () => socket.destroy());
    socket.on('error', () => remote.destroy());
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  server.unref();
  adb('reverse', 'tcp:5000', 'tcp:5000');
  adb('reverse', 'tcp:8081', 'tcp:' + server.address().port);
  setTimeout(() => {
    try {
      adb('reverse', 'tcp:8081', 'tcp:8081');
      console.log('USB now connected directly to Metro.');
    } catch {
      console.warn('USB disconnected. Reconnect the phone and run npm run phone:usb again.');
    } finally {
      server.close();
    }
  }, 60000);
  console.log(
    adb(
      'shell',
      'am',
      'start',
      '-S',
      '-W',
      '-a',
      'android.intent.action.VIEW',
      '-d',
      'exp://127.0.0.1:8081',
      '-p',
      'host.exp.exponent'
    )
  );
} catch (error) {
  metroProcess?.kill();
  console.error(
    error.code === 'ENOENT'
      ? 'Install Android Platform Tools and add adb to PATH.'
      : error.message === 'fetch failed'
        ? 'Start the backend on 5000 and Expo on 8081.'
        : error.message
  );
  process.exitCode = 1;
}
