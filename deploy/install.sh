#!/usr/bin/env bash
# =====================================================================================================
# Lead Radar: fresh install (and update) on an Ubuntu 22.04+ / Debian 12+ server. No Docker.
#
# You edit ONE file: deploy/.env  (copy deploy/env.example to deploy/.env and fill it in).
# Then, as root, from the project folder on the server:
#       bash deploy/install.sh
# Run it again any time after uploading new code: it updates and restarts everything.
#
# What it sets up
#   lead-radar-web     the dashboard (Next.js)   127.0.0.1:3000 (all addresses if no DOMAIN)
#   lead-radar-worker  the background helper
#   n8n                installed globally (npm), runs as a service, localhost only (or N8N_DOMAIN)
#                      the Postgres login "Supabase Leads DB" is created from DB_* in deploy/.env
#                      all workflows in n8n/workflows are imported and switched on
#   nginx + HTTPS      only when DOMAIN (and/or N8N_DOMAIN) is set
# It never upgrades system packages and never touches the firewall.
# =====================================================================================================
set -euo pipefail

say()  { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[33mWARNING: %s\033[0m\n' "$*" >&2; WARNED=1; }
die()  { printf '\033[31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }
WARNED=0

[ "$(id -u)" = 0 ] || die "Run as root:  sudo bash deploy/install.sh"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
CONF="$SRC_DIR/deploy/.env"
[ -f "$CONF" ] || die "Missing $CONF. Copy deploy/env.example to deploy/.env and fill it in."
[ -f "$SRC_DIR/package.json" ] || die "Run this from the project folder (package.json not found)."

set -a; . "$CONF"; set +a

# ---------- settings ----------
APP_NAME="lead-radar"; APP_USER="leadradar"; APP_DIR="/opt/$APP_NAME"; PORT=3000
N8N_USER="n8n"; N8N_DATA="/var/lib/n8n"; N8N_PORT=5678
DOMAIN="${DOMAIN:-}"; N8N_DOMAIN="${N8N_DOMAIN:-}"; LE_EMAIL="${LE_EMAIL:-}"
N8N_TIMEZONE="${N8N_TIMEZONE:-Etc/UTC}"
DB_PORT="${DB_PORT:-5432}"; DB_NAME="${DB_NAME:-postgres}"; DB_USER="${DB_USER:-postgres}"; DB_SSL="${DB_SSL:-require}"

for v in SUPABASE_URL SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY DB_HOST DB_PASSWORD; do
  [ -n "${!v:-}" ] || die "$v is empty in deploy/.env"
done
[ -n "${VAPID_PUBLIC_KEY:-}" ] && [ -n "${VAPID_PRIVATE_KEY:-}" ] || warn "No VAPID keys: phone notifications stay off until you add them and run this again."
for v in SUPABASE_URL SUPABASE_ANON_KEY SUPABASE_SERVICE_ROLE_KEY DB_HOST DB_PASSWORD; do
  case "${!v}" in *\'*) die "$v contains a single quote, which is not allowed" ;; esac
done

# ---------- packages ----------
say "Installing needed packages"
export DEBIAN_FRONTEND=noninteractive
need=()
for p in curl ca-certificates rsync openssl nginx; do dpkg -s "$p" >/dev/null 2>&1 || need+=("$p"); done
{ [ -n "$DOMAIN" ] || [ -n "$N8N_DOMAIN" ]; } && ! command -v certbot >/dev/null 2>&1 && need+=(certbot python3-certbot-nginx)
if [ "${#need[@]}" -gt 0 ]; then apt-get update -qq && apt-get install -y -qq "${need[@]}" >/dev/null; fi

if ! command -v node >/dev/null 2>&1 || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  say "Installing Node.js 22"
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null
  apt-get install -y -qq nodejs >/dev/null
fi
NODE_BIN="$(command -v node)"
case "$NODE_BIN" in /root/*|/home/*) die "Node.js is installed inside a home folder ($NODE_BIN). Install it system-wide." ;; esac
echo "Node $(node -v)"

# ---------- app user and code ----------
id "$APP_USER" >/dev/null 2>&1 || useradd --system --home-dir "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
mkdir -p "$APP_DIR"
say "Copying the code to $APP_DIR"
rsync -a --delete \
  --exclude='.git/' --exclude='.env' --exclude='.env.*' --exclude='deploy/.env' --exclude='worker/.env' --exclude='.dev-tools/' \
  --exclude='node_modules/' --exclude='.next/' --exclude='*.tsbuildinfo' --exclude='.npm/' \
  "$SRC_DIR"/ "$APP_DIR"/
chown -R "$APP_USER:$APP_USER" "$APP_DIR"
as_app() { runuser -u "$APP_USER" -- env HOME="$APP_DIR" npm_config_cache="$APP_DIR/.npm" "$@"; }

# ---------- the app's .env (rebuilt from deploy/.env every run) ----------
PUBLIC_HOST="$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for(i=1;i<=NF;i++) if($i=="src"){print $(i+1);exit}}' || true)"
PUBLIC_HOST="${PUBLIC_HOST:-$(hostname -I | awk '{print $1}')}"
if [ -n "$DOMAIN" ]; then WANT_HOST="127.0.0.1"; WANT_URL="https://$DOMAIN"; else WANT_HOST="0.0.0.0"; WANT_URL="http://$PUBLIC_HOST:$PORT"; fi
say "Writing $APP_DIR/.env"
(
  umask 077
  {
    echo "PORT='$PORT'"
    echo "HOST='$WANT_HOST'"
    echo "DASHBOARD_URL='$WANT_URL'"
    echo "NEXT_PUBLIC_SUPABASE_URL='$SUPABASE_URL'"
    echo "NEXT_PUBLIC_SUPABASE_ANON_KEY='$SUPABASE_ANON_KEY'"
    # everything else from deploy/.env (VAPID, SUPABASE_URL, service role, your extra lines),
    # without the settings that only the installer needs
    grep -vE '^[[:space:]]*(#|$)|^(DOMAIN|N8N_DOMAIN|LE_EMAIL|N8N_TIMEZONE|SUPABASE_ANON_KEY|DB_[A-Z]+|PORT|HOST|DASHBOARD_URL|NEXT_PUBLIC_[A-Z_]+)=' "$CONF" || true
  } > "$APP_DIR/.env"
)
chown "$APP_USER:$APP_USER" "$APP_DIR/.env"; chmod 600 "$APP_DIR/.env"

say "Installing packages and building (a few minutes)"
as_app bash -c 'cd "$1" && npm ci --no-audit --no-fund && set -a && . ./.env && set +a && npm run build' _ "$APP_DIR"

# ---------- web + worker services ----------
say "Creating the web and worker services"
cat > /etc/systemd/system/$APP_NAME-web.service <<EOF
[Unit]
Description=$APP_NAME dashboard (website)
After=network-online.target
Wants=network-online.target

[Service]
User=$APP_USER
Group=$APP_USER
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
Environment=NEXT_TELEMETRY_DISABLED=1
EnvironmentFile=$APP_DIR/.env
ExecStart=$NODE_BIN $APP_DIR/node_modules/next/dist/bin/next start -p $PORT -H $WANT_HOST
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
SyslogIdentifier=$APP_NAME-web

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/$APP_NAME-worker.service <<EOF
[Unit]
Description=$APP_NAME background helper (worker)
After=network-online.target
Wants=network-online.target

[Service]
User=$APP_USER
Group=$APP_USER
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
EnvironmentFile=$APP_DIR/.env
ExecStart=$NODE_BIN $APP_DIR/worker/index.mjs
KillMode=control-group
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
SyslogIdentifier=$APP_NAME-worker

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable "$APP_NAME-web" "$APP_NAME-worker" >/dev/null 2>&1
systemctl restart "$APP_NAME-web" "$APP_NAME-worker"

# ---------- n8n (global install, own service) ----------
say "Setting up n8n"
if ! command -v n8n >/dev/null 2>&1; then
  echo "Installing n8n globally (npm install -g n8n). This can take several minutes."
  npm install -g n8n --no-audit --no-fund >/dev/null 2>&1 || die "Could not install n8n. Try by hand: npm install -g n8n"
fi
N8N_BIN="$(command -v n8n)"
echo "n8n $("$N8N_BIN" --version 2>/dev/null | head -n1)"

id "$N8N_USER" >/dev/null 2>&1 || useradd --system --home-dir "$N8N_DATA" --shell /usr/sbin/nologin "$N8N_USER"
mkdir -p "$N8N_DATA"; chown "$N8N_USER:$N8N_USER" "$N8N_DATA"; chmod 750 "$N8N_DATA"

# n8n.env: the encryption key is created once and kept forever (if it changed, saved credentials would stop working).
# The address lines are rewritten on every run so adding N8N_DOMAIN later works.
# n8n saves its key in $N8N_DATA/.n8n/config the first time it starts, and refuses to run if n8n.env differs.
# So that saved key (if any) wins, then the one already in n8n.env, then a new one.
KEY_LINE=""
if [ -f "$N8N_DATA/.n8n/config" ]; then
  k="$(node -p 'try{JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).encryptionKey||""}catch(e){""}' "$N8N_DATA/.n8n/config")"
  [ -z "$k" ] || KEY_LINE="N8N_ENCRYPTION_KEY='$k'"
fi
[ -n "$KEY_LINE" ] || KEY_LINE="$(grep '^N8N_ENCRYPTION_KEY=' "$N8N_DATA/n8n.env" 2>/dev/null || true)"
[ -n "$KEY_LINE" ] || KEY_LINE="N8N_ENCRYPTION_KEY='$(openssl rand -hex 24)'"
(
  umask 077
  {
    echo "$KEY_LINE"
    if [ -n "$N8N_DOMAIN" ]; then
      echo "N8N_HOST='$N8N_DOMAIN'"; echo "N8N_PROTOCOL='https'"; echo "WEBHOOK_URL='https://$N8N_DOMAIN/'"
    else
      echo "N8N_SECURE_COOKIE='false'"
    fi
  } > "$N8N_DATA/n8n.env"
)
chown "$N8N_USER:$N8N_USER" "$N8N_DATA/n8n.env"; chmod 600 "$N8N_DATA/n8n.env"

cat > /etc/systemd/system/n8n.service <<EOF
[Unit]
Description=n8n workflow automation
After=network-online.target
Wants=network-online.target

[Service]
User=$N8N_USER
Group=$N8N_USER
WorkingDirectory=$N8N_DATA
Environment=HOME=$N8N_DATA
Environment=N8N_USER_FOLDER=$N8N_DATA
Environment=N8N_PORT=$N8N_PORT
Environment=N8N_LISTEN_ADDRESS=127.0.0.1
Environment=GENERIC_TIMEZONE=$N8N_TIMEZONE
Environment=TZ=$N8N_TIMEZONE
Environment=N8N_DIAGNOSTICS_ENABLED=false
Environment=N8N_PERSONALIZATION_ENABLED=false
EnvironmentFile=$N8N_DATA/n8n.env
ExecStart=$N8N_BIN start
Restart=always
RestartSec=5
SyslogIdentifier=n8n

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable n8n >/dev/null 2>&1

n8n_cli() {
  runuser -u "$N8N_USER" -- env HOME="$N8N_DATA" N8N_USER_FOLDER="$N8N_DATA" \
    bash -c 'cd "$N8N_USER_FOLDER" && set -a && . ./n8n.env && set +a && exec n8n "$@"' _ "$@"
}
wait_n8n() { local i; for i in $(seq 1 60); do curl -fsS -o /dev/null "http://127.0.0.1:$N8N_PORT/healthz" 2>/dev/null && return 0; sleep 2; done; return 1; }

# Import while n8n is stopped (CLI and server must not use the database at the same time).
systemctl stop n8n 2>/dev/null || true

TMP="$(mktemp -d)"; chown "$N8N_USER:$N8N_USER" "$TMP"; chmod 700 "$TMP"   # private, only the n8n user can open it
trap 'rm -rf "$TMP"' EXIT

say "Creating the n8n login \"Supabase Leads DB\" from deploy/.env"
node -e '
  const e = process.env;
  const cred = [{
    id: "supabase-cred", name: "Supabase Leads DB", type: "postgres",
    data: { host: e.DB_HOST, port: Number(e.DB_PORT), database: e.DB_NAME, user: e.DB_USER,
            password: e.DB_PASSWORD, ssl: e.DB_SSL, maxConnections: 100 }
  }];
  require("fs").writeFileSync(process.argv[1], JSON.stringify(cred));
' "$TMP/credentials.json"
chown "$N8N_USER" "$TMP/credentials.json"
n8n_cli import:credentials --input="$TMP/credentials.json" || die "n8n could not import the database login (the n8n message is printed above)."

say "Importing the workflows"
ids=()
for f in "$SRC_DIR"/n8n/workflows/*.json; do
  [ -e "$f" ] || continue
  cp "$f" "$TMP/"; chown "$N8N_USER" "$TMP/$(basename "$f")"
  if n8n_cli import:workflow --input="$TMP/$(basename "$f")" >/dev/null; then
    id="$(node -p 'const w=require(process.argv[1]); String(Array.isArray(w)?w[0].id:w.id)' "$f")"
    ids+=("$id")
  else
    warn "Could not import $(basename "$f")"
  fi
done
notlive=()
for id in "${ids[@]}"; do
  n8n_cli publish:workflow --id="$id" >/dev/null 2>&1 || n8n_cli update:workflow --id="$id" --active=true >/dev/null 2>&1 || notlive+=("$id")
done
[ "${#notlive[@]}" -eq 0 ] || warn "Imported but not switched on: ${notlive[*]}. Open the n8n editor and press Publish on them."

systemctl start n8n
wait_n8n || warn "n8n did not answer on port $N8N_PORT. Look at: journalctl -u n8n -n 50"

# ---------- nginx + HTTPS ----------
cert_for() {
  [ -d "/etc/letsencrypt/live/$1" ] && return 0
  local args=(--nginx -d "$1" --non-interactive --agree-tos --redirect)
  if [ -n "$LE_EMAIL" ]; then args+=(-m "$LE_EMAIL"); else args+=(--register-unsafely-without-email); fi
  certbot "${args[@]}" >/dev/null 2>&1 || warn "Could not get HTTPS for $1. Check its DNS points at this server, then run this script again."
}
add_site() { # name domain port
  local site="/etc/nginx/sites-available/$1"
  if [ ! -e "$site" ]; then
    cat > "$site" <<EOF
server {
    listen 80;
    server_name $2;
    client_max_body_size 25m;
    location / {
        proxy_pass http://127.0.0.1:$3;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 300s;
    }
}
EOF
    ln -sf "$site" "/etc/nginx/sites-enabled/$1"
    if ! nginx -t >/dev/null 2>&1; then rm -f "/etc/nginx/sites-enabled/$1" "$site"; die "nginx rejected the site $1 (removed again). Run: nginx -t"; fi
    systemctl reload nginx
  fi
  cert_for "$2"
}
[ -z "$DOMAIN" ]     || { say "nginx + HTTPS for $DOMAIN";     add_site "$APP_NAME" "$DOMAIN" "$PORT"; }
[ -z "$N8N_DOMAIN" ] || { say "nginx + HTTPS for $N8N_DOMAIN"; add_site "n8n" "$N8N_DOMAIN" "$N8N_PORT"; }

# ---------- check ----------
say "Checking"
up=0
for _ in $(seq 1 30); do curl -fsS -o /dev/null "http://127.0.0.1:$PORT/login" 2>/dev/null && { up=1; break; }; sleep 2; done
[ "$up" = 1 ] || warn "The website did not answer. Look at: journalctl -u $APP_NAME-web -n 50"
systemctl is-active --quiet "$APP_NAME-worker" || warn "The worker is not running. Look at: journalctl -u $APP_NAME-worker -n 50"
systemctl is-active --quiet n8n || warn "n8n is not running. Look at: journalctl -u n8n -n 50"

echo
echo "Dashboard: $WANT_URL"
if [ -n "$N8N_DOMAIN" ]; then echo "n8n:       https://$N8N_DOMAIN"; else echo "n8n:       from your computer run  ssh -L $N8N_PORT:127.0.0.1:$N8N_PORT root@$PUBLIC_HOST  then open http://localhost:$N8N_PORT"; fi
echo "Logs:      journalctl -u $APP_NAME-web -f | journalctl -u $APP_NAME-worker -f | journalctl -u n8n -f"
[ "$WARNED" = 0 ] && echo "Done. No warnings." || echo "Done, with warnings above."
