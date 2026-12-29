// Saves this account's fixed ngrok dev domain in the laptop and APK settings.
import { readFileSync, writeFileSync } from 'node:fs';

const host = (process.argv[2] || '')
  .trim()
  .replace(/^https?:\/\//i, '')
  .replace(/\/.*$/, '')
  .toLowerCase();
if (!/^[a-z0-9-]+\.ngrok-free\.(dev|app)$/.test(host) || /(\d+-){3}\d+\./.test(host)) {
  console.error('Use the fixed domain from https://dashboard.ngrok.com/domains');
  process.exit(1);
}
const origin = 'https://' + host;
const save = (path, pattern, value) => {
  const file = new URL(path, import.meta.url);
  writeFileSync(file, readFileSync(file, 'utf8').replace(pattern, value));
};
save('../.env.laptop', /^(FRONTEND_URL|VITE_API_URL)=.*$/gm, '$1=' + origin);
save('../../Mobile/eas.json', /("EXPO_PUBLIC_API_URL": )"[^"]*"/, `$1"${origin}"`);
console.log('Saved for the website, API and APK: ' + origin);
