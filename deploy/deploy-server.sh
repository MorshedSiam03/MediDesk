#!/bin/bash
# Push the latest server code from this PC to the VPS and restart it.
# Run from Git Bash:  bash deploy/deploy-server.sh
# Never sends .env or node_modules; the VPS keeps its own .env.
set -euo pipefail
cd "$(dirname "$0")/../server"
VPS=root@88.222.241.190
KEY=~/.ssh/svtc_vps
PKG=$(mktemp -d)/medidesk-server.tgz

tar -czf "$PKG" package.json package-lock.json ecosystem.config.cjs .env.example src scripts
scp -i $KEY -q "$PKG" $VPS:/root/.medidesk/medidesk-server.tgz
ssh -i $KEY $VPS 'set -e
  export PATH=/root/.nvm/versions/node/v22.11.0/bin:$PATH
  cd /var/www/medidesk/server
  tar -xzf /root/.medidesk/medidesk-server.tgz
  npm ci --omit=dev --no-audit --no-fund | tail -1
  pm2 restart medidesk-api --update-env
  sleep 3
  curl -sf http://127.0.0.1:5002/api/health && echo "  <- MediDesk API ok"'
curl -s -o /dev/null -w "Desh Medical API: %{http_code}\n" https://api.deshmedicalbd.com/
curl -s -o /dev/null -w "SVTC API: %{http_code}\n" https://svtc-api.deshmedicalbd.com/api/health
