# Cozykin Stays | College deployment

Use a new isolated demo with synthetic data. The steps assume Ubuntu on Oracle Cloud, a free DNS hostname and an unused Always Free allocation. Replace HOSTNAME with your actual DNS name everywhere. Check the cost estimate before creating resources. Stop if a paid upgrade is requested.

## 1. Allocate the host

- Sign in at https://cloud.oracle.com and select your home region. Create an Always Free eligible Ubuntu VM with a public IPv4 address. Try VM.Standard.A1.Flex with 1 OCPU, 6 GB RAM and the default eligible boot disk. Save the SSH private key privately. Capacity varies.
- Allow inbound TCP 80 and 443 through the OCI security list and the Ubuntu firewall. Restrict SSH port 22 to your IP. Keep 5000 and database ports closed to the public. Check existing firewall rules before changing them.
- Register a free DuckDNS subdomain at https://www.duckdns.org and point it to the VM public IP. Keep its token private. Use that hostname throughout the demo.
- On Windows, connect with ssh -i "C:\path\demo.key" ubuntu@VM_IP after verifying the host key. Use the same key for scp.

## 2. Provision Oracle

Create an Always Free Autonomous Database for transaction processing. Use a public endpoint restricted by an access control list to the VM outbound public IP. Allow TLS connections without requiring mutual TLS. Under Database Connection choose TLS and copy the entire low service connection descriptor beginning with (description=...). Keep its certificate checks. Do not use a local XE service name.

In Database Actions SQL as ADMIN, create an isolated schema with a new password. If the SQL console needs an IP exception, restrict it to your own IP temporarily and remove it afterward.

```sql
CREATE USER cozykin_stays IDENTIFIED BY "INSERT_A_UNIQUE_RANDOM_PASSWORD" DEFAULT TABLESPACE DATA QUOTA 250M ON DATA;
GRANT CREATE SESSION, CREATE TABLE, CREATE SEQUENCE TO cozykin_stays;
```

## 3. Transfer only the application

From the repository root in Windows PowerShell, use the current working files. These commands exclude local secrets, private uploads and node_modules. Check the archive listing before transferring it.

```powershell
$archive = Join-Path $env:TEMP 'cozykin-demo-source.tar.gz'
tar -czf $archive --exclude=node_modules --exclude=dist --exclude=.env --exclude=".env.*" --exclude=uploads --exclude=.git --exclude="*.log" --exclude="*.pem" --exclude="*.key" --exclude=".agents" Backend Frontend
tar -tf $archive
scp -i "C:\path\demo.key" $archive ubuntu@VM_IP:~/
```

Install Node.js 22 LTS or a compatible newer LTS with npm on the VM. Use the Linux instructions at https://nodejs.org/en/download. Run the following as ubuntu.

```bash
mkdir -p ~/cozykin
cd ~/cozykin
tar -xzf ~/cozykin-demo-source.tar.gz
npm --prefix Backend ci
npm --prefix Frontend ci
VITE_API_URL=https://HOSTNAME VITE_DEMO_MODE=false npm --prefix Frontend run build
sudo mkdir -p /srv/cozykin
sudo cp -r Frontend/dist/. /srv/cozykin/
cd Backend
umask 077
touch .env
chmod 600 .env
nano .env
```

## 4. Set server variables

Use fresh random secrets. Run openssl rand -hex 32 separately for each secret. Use your own private admin contact details and a strong unique password. Never reuse the local testing password. Leave email, SMS, TURN and payment credentials unset unless you specifically need those features and have configured safe test accounts.

```dotenv
NODE_ENV=production
PORT=5000
FRONTEND_URL=https://HOSTNAME
ORACLE_PROFILE=legacy
ORACLE_USER=cozykin_stays
ORACLE_PASSWORD="YOUR_DATABASE_PASSWORD"
ORACLE_CONNECT_STRING="YOUR_COMPLETE_SINGLE_LINE_TLS_DESCRIPTOR"
ORACLE_POOL_MIN=1
ORACLE_POOL_MAX=4
ORACLE_POOL_INCREMENT=1
JWT_ACCESS_SECRET=FIRST_RANDOM_SECRET
JWT_REFRESH_SECRET=SECOND_RANDOM_SECRET
FILE_ENCRYPTION_KEY=THIRD_RANDOM_SECRET
SUPER_ADMIN_NAME="Demo Administrator"
SUPER_ADMIN_EMAIL=YOUR_EMAIL
SUPER_ADMIN_MOBILE=YOUR_MOBILE
SUPER_ADMIN_PASSWORD="YOUR_UNIQUE_ADMIN_PASSWORD"
```

From ~/cozykin/Backend, run npm run migrate once on the new schema, then npm run db:check. Resolve any Oracle errors before launching. The production server rejects seeding. For an isolated demo only, before exposing the service, run the following one-off fixture setup with a unique password. Skip this step if real data is present. No public service should run in development mode.

```bash
read -rs -p 'Unique demo password (at least 16 characters): ' SEED_PASSWORD
export SEED_PASSWORD
NODE_ENV=development npm run seed:check
NODE_ENV=development npm run seed:review
unset SEED_PASSWORD
```

Use resident@example.test for the resident walkthrough. Verify the seed output and sign in before the event. Remove bootstrap credentials from .env after creating the admin. Keep the encryption key backed up privately.

## 5. Start the API and serve HTTPS

From ~/cozykin/Backend as ubuntu, install PM2 and start the API. If using a system Node installation, use a writable npm prefix. Run the startup command printed by PM2 and then save.

```bash
npm install -g pm2
pm2 start server.js --name cozykin-api
pm2 startup
pm2 save
curl -fsS http://127.0.0.1:5000/api/ready
```

Install Caddy from https://caddyserver.com/docs/install#debian-ubuntu-raspbian. On this dedicated VM, set /etc/caddy/Caddyfile to the following, replacing HOSTNAME with your DNS name.

```caddyfile
HOSTNAME {
    @backend path /api /api/* /socket.io /socket.io/* /uploads/public/*
    handle @backend {
        reverse_proxy 127.0.0.1:5000
    }
    handle {
        root * /srv/cozykin
        try_files {path} /index.html
        file_server
    }
}
```

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
curl -fsS https://HOSTNAME/api/health
curl -fsS https://HOSTNAME/api/ready
```

Confirm JSON with production and ready=true. Check the website, login, rooms and logout over cellular data. The backend currently has no Express trust proxy configuration, so clients can share rate limits behind Caddy. Keep the demo small. Public multi-user operation needs a reviewed proxy configuration. Check free resource availability the day before the event.

## 6. Build and install a signed Android release APK

Use the existing production-apk profile in Mobile/eas.json. Set EXPO_PUBLIC_API_URL to the HTTPS origin without /api or a trailing slash. Do not put private keys in Expo variables. In PowerShell from the project root run the following after verifying the API.

```powershell
Set-Location Mobile
$origin = 'https://HOSTNAME'
if ((Invoke-RestMethod "$origin/api/ready").data.ready -ne $true) { throw 'Database unavailable' }
npx eas-cli@latest login
npx eas-cli@latest project:info
npx eas-cli@latest env:list --environment production
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_API_URL --value $origin --visibility plaintext
npx eas-cli@latest build --platform android --profile production-apk
```

If the variable exists, edit it in the Expo dashboard instead of creating a duplicate. Confirm the linked project belongs to monikasrips-team. Use the existing Android signing key for updates. For a first build, allow Expo to generate a keystore and protect it. Check the free quota before submission. Download the .apk artifact from the completed build page, install on a test phone and verify sign-in on cellular data without Metro or Expo Go. Changing the API hostname requires a rebuild with the new value.

## 7. After the demonstration

Sign out and remove demo access. Stop or delete unused cloud resources after saving any required data. Check for retained volumes, backups and IP addresses. Remove the DNS record when releasing the IP.

