#!/usr/bin/env bash
# 皮影云幕 服务端一键安装（Ubuntu/Debian 或 Rocky/AlmaLinux，apt/dnf 自适应）
# 用法：bash install-server.sh
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/piying-yunmu}"
SERVICE_NAME="piying-yunmu"
SERVICE_USER="piying"
PUBLIC_PORT="${PUBLIC_PORT:-8788}"

log() { echo "[deploy] $*"; }
fail() { echo "[deploy][ERROR] $*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || fail "请用 root 运行（sudo bash install-server.sh）"

if command -v apt-get >/dev/null 2>&1; then
  PKG=apt
elif command -v dnf >/dev/null 2>&1; then
  PKG=dnf
else
  fail "未识别包管理器（既无 apt-get 也无 dnf），请贴出 /etc/os-release 更换脚本"
fi

log "包管理器：$PKG"
if [ "$PKG" = apt ]; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -y
  apt-get install -y curl ca-certificates gnupg tar mysql-server
else
  dnf install -y curl ca-certificates gnupg2 tar mysql-server
fi

# ---- Node 20 ----
NODE_OK=0
if command -v node >/dev/null 2>&1; then
  MAJOR="$(node -v | sed 's/^v//' | cut -d. -f1)"
  [ "$MAJOR" -ge 18 ] && NODE_OK=1
fi
if [ "$NODE_OK" -eq 0 ]; then
  log "安装 Node 20 ..."
  if [ "$PKG" = apt ]; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt-get install -y nodejs
  else
    curl -fsSL https://rpm.nodesource.com/setup_20.x | bash -
    dnf install -y nodejs
  fi
fi
log "node $(node -v)"

# ---- MySQL 启动 ----
systemctl enable --now mysqld 2>/dev/null || systemctl enable --now mysql 2>/dev/null || true
for i in $(seq 1 30); do
  mysqladmin ping --silent >/dev/null 2>&1 && break
  sleep 1
done
mysqladmin ping >/dev/null 2>&1 || fail "MySQL 未就绪"

# ---- 目录与用户 ----
id -u "$SERVICE_USER" >/dev/null 2>&1 || useradd -r -s /bin/false "$SERVICE_USER"
mkdir -p "$APP_DIR"
[ -f "$APP_DIR/server/src/ai-server.js" ] || fail "缺少 $APP_DIR/server，请先上传并解压代码包"
[ -f "$APP_DIR/.env.local" ] || fail "缺少 $APP_DIR/.env.local，请先按 README 创建"

# 整个 APP_DIR 归服务用户（npm 需要在 server/ 下建 node_modules，且必须能穿过父目录；
# 只 chown server/ 而父目录 750 root 会导致 EACCES mkdir）
chown -R "$SERVICE_USER:$SERVICE_USER" "$APP_DIR"
chmod 750 "$APP_DIR"
chmod 640 "$APP_DIR/.env.local"
mkdir -p "/home/$SERVICE_USER"
chown "$SERVICE_USER:$SERVICE_USER" "/home/$SERVICE_USER"

# ---- 导入数据库（fresh install，已存在则跳过） ----
if mysql -N -e "SHOW DATABASES LIKE 'cloud_shadow_legacy'" 2>/dev/null | grep -q cloud_shadow_legacy; then
  log "cloud_shadow_legacy 已存在，跳过导入"
else
  SQL="$APP_DIR/database/release/cloud_shadow_v2_full.sql"
  [ -f "$SQL" ] || fail "缺少 $SQL（请上传 database 目录）"
  log "导入 $SQL（约需 1-2 分钟）..."
  mysql < "$SQL"
  log "数据库导入完成"
fi

# ---- 按 .env.local 创建数据库账号 ----
get_env() { grep -E "^$1=" "$APP_DIR/.env.local" | head -n1 | cut -d= -f2- | tr -d '\r' | sed -e 's/^"//' -e 's/"$//'; }
DB_USER="$(get_env DB_USER)"; DB_PASS="$(get_env DB_PASSWORD)"; DB_NAME="$(get_env DB_NAME)"
[ -n "$DB_USER" ] && [ -n "$DB_PASS" ] && [ -n "$DB_NAME" ] || fail ".env.local 缺少 DB_USER / DB_PASSWORD / DB_NAME"
mysql -e "CREATE USER IF NOT EXISTS '${DB_USER}'@'%' IDENTIFIED BY '${DB_PASS}';" \
        -e "ALTER USER '${DB_USER}'@'%' IDENTIFIED BY '${DB_PASS}';" \
        -e "GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'%'; FLUSH PRIVILEGES;"
log "数据库账号 ${DB_USER} 已授权 ${DB_NAME}"

# ---- 依赖 ----
log "安装服务端依赖 ..."
cd "$APP_DIR/server"
sudo -u "$SERVICE_USER" env HOME="/home/$SERVICE_USER" npm install --omit=dev --no-audit --no-fund

# ---- systemd ----
install -m 644 "$APP_DIR/deploy/piying-yunmu.service" "/etc/systemd/system/${SERVICE_NAME}.service"
systemctl daemon-reload
systemctl enable "$SERVICE_NAME"
systemctl restart "$SERVICE_NAME"
sleep 2
systemctl is-active --quiet "$SERVICE_NAME" || { journalctl -u "$SERVICE_NAME" -n 40 --no-pager; fail "服务启动失败"; }

# ---- 防火墙 ----
if command -v ufw >/dev/null 2>&1; then ufw allow "${PUBLIC_PORT}/tcp" || true; fi
if command -v firewall-cmd >/dev/null 2>&1; then firewall-cmd --permanent --add-port="${PUBLIC_PORT}/tcp" && firewall-cmd --reload || true; fi

log "安装完成"
log "本机健康检查：curl http://127.0.0.1:${PUBLIC_PORT}/healthz"
log "查看日志：journalctl -u ${SERVICE_NAME} -f"
if command -v getenforce >/dev/null 2>&1 && [ "$(getenforce 2>/dev/null || echo '')" = "Enforcing" ]; then
  log "检测到 SELinux Enforcing：用 Nginx 反代 8788 前请执行 setsebool -P httpd_can_network_connect 1"
fi
