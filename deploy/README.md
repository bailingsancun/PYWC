# 部署到云服务器（Rocky Linux 9 · 全新服务器 · www.blsc.fjqwm.cn）

目标：把 `server/`（Node 服务，含 AI / 页面数据 / 微信 / 素材）部署到 `8.159.148.98`，用 Nginx 反代 + Let's Encrypt 证书，最终通过 `https://www.blsc.fjqwm.cn` 访问。

> ⚠️ 这台 ECS 位于上海（中国内地）。按阿里云规则，域名指向内地服务器并在 80/443 对外提供 Web 服务前，域名必须完成 **ICP 备案**；未备案时云侧会拦截 80/443 访问。若尚未备案，只能先在服务器本机联调，不能对外用域名。
>
> 所有密码/密钥只写在服务器 `/opt/piying-yunmu/.env.local`（权限 640），本目录所有文件都不含密钥。

## 0. 前置条件

- **SSH 公钥要先授权**（否则 `Permission denied (publickey,gssapi-keyex,gssapi-with-mic)`）：
  1. 本机 PowerShell 检查密钥：`Get-ChildItem "$env:USERPROFILE\.ssh"`；没有就生成（一路回车）：`ssh-keygen -t ed25519 -C "piying-deploy"`；
  2. 复制公钥内容：`Get-Content "$env:USERPROFILE\.ssh\id_ed25519.pub"`；
  3. 登录服务器（阿里云 Workbench / VNC，或已有 root 终端）写入：

```bash
# 登录用户是 deepseek：
mkdir -p ~/.ssh && chmod 700 ~/.ssh
echo 'ssh-ed25519 AAAA...粘贴你本机的公钥...' >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys

# 若当前是 root，且准备用 deepseek 上传：
mkdir -p /home/deepseek/.ssh && chmod 700 /home/deepseek/.ssh
echo 'ssh-ed25519 AAAA...粘贴你本机的公钥...' >> /home/deepseek/.ssh/authorized_keys
chmod 600 /home/deepseek/.ssh/authorized_keys
chown -R deepseek:deepseek /home/deepseek/.ssh
```

  4. 本机验证：`ssh deepseek@8.159.148.98 "echo ssh-ok"`，输出 `ssh-ok` 即成功（首次会问 host fingerprint，输 yes）。
- **如果 SSH 提示 `Enter passphrase for key ...`（私钥带口令）**：脚本默认 `BatchMode=yes` 无法输入口令，会直接 `Permission denied`。二选一：
  - 推荐用 ssh-agent（管理员 PowerShell 执行一次 `Set-Service ssh-agent -StartupType Automatic; Start-Service ssh-agent`，然后普通 PowerShell 执行 `ssh-add "$env:USERPROFILE\.ssh\id_ed25519"` 输入一次口令），之后脚本无提示；
  - 或上传时加 `-Interactive` 参数，手动输入口令：`powershell -ExecutionPolicy Bypass -File deploy\upload.ps1 -Server deepseek@8.159.148.98 -Interactive`。
- 或者完全不用 SSH 上传：用阿里云 Workbench 网页终端在服务器上执行所有命令，文件通过 Workbench 文件传输上传（素材 736MB 较慢，可先用 `-SkipAssets` 思路只传 `piying-server.tgz` 跑通接口）。
- 域名 `www.blsc.fjqwm.cn` 已解析到 `8.159.148.98`（已确认生效）。
- 阿里云控制台 → 安全组入方向放行 `22`、`80`、`443`（`8788` 不需要对公网开放）。

## 1. 本机上传（Windows PowerShell，在项目根目录执行）

```powershell
powershell -ExecutionPolicy Bypass -File deploy\upload.ps1 -Server deepseek@8.159.148.98
```

脚本会：打包 `server / database / deploy`（自动排除 `node_modules`），上传到登录用户家目录的 `~/piying-upload/`；再上传素材 `storage/assets/legacy-import`（约 736MB：images 641MB + videos 94MB + data 1.5MB）。
只先跑通接口可加 `-SkipAssets`，素材之后用 WinSCP 断点续传。

### 方式 B（不配 SSH）：阿里云 Workbench 文件上传

1. 本机打包（默认输出 `%TEMP%\piying-package`）：

```powershell
powershell -ExecutionPolicy Bypass -File deploy\pack.ps1
```

生成：`piying-server.tgz`（约 1MB，代码+SQL+部署脚本，无 node_modules）与 `legacy-import.tar.gz.part-00 … part-04`（素材按 150MB 分卷，共约 730MB；`-SkipAssets` 可只打代码包；`-AssetPartMB 0` 可打成单个 `legacy-import.tar.gz`）。

2. 阿里云控制台 → ECS 实例 → 远程连接 → **Workbench** → 登录后在终端建目录并把文件上传进去：
   - 终端先执行 `mkdir -p /tmp/piying-upload`；
   - 在 Workbench「文件管理/文件树」打开 `/tmp/piying-upload`，把 `piying-server.tgz` 和 5 个 `.part-XX` 全部上传（Workbench Linux 单文件上限 1200MB，但**不支持断点续传**，所以用 150MB 分卷更稳，失败只重传那一卷）。

3. 服务器终端执行：

```bash
cd /tmp/piying-upload
ls -lh                                  # 应看到 piying-server.tgz 与 5 个 .part-XX
cat legacy-import.tar.gz.part-* > legacy-import.tar.gz
rm -f legacy-import.tar.gz.part-*       # 可选：合并后删分卷释放空间
sudo mkdir -p /opt/piying-yunmu
sudo tar -xzf /tmp/piying-upload/piying-server.tgz -C /opt/piying-yunmu
sudo mkdir -p /opt/piying-yunmu/storage/assets
sudo tar -xzf /tmp/piying-upload/legacy-import.tar.gz -C /opt/piying-yunmu/storage/assets
ls /opt/piying-yunmu                    # server database deploy
ls /opt/piying-yunmu/storage/assets/legacy-import   # images videos data
```

若打包时用了 `-AssetPartMB 0`（未分卷），直接上传 `legacy-import.tar.gz`、跳过 `cat` 合并即可。

上传完成后在服务器上解压（脚本会打印实际路径）：

```bash
sudo mkdir -p /opt/piying-yunmu
sudo tar -xzf ~/piying-upload/piying-server.tgz -C /opt/piying-yunmu
sudo mkdir -p /opt/piying-yunmu/storage/assets
sudo cp -r ~/piying-upload/assets/legacy-import /opt/piying-yunmu/storage/assets/
ls /opt/piying-yunmu        # server  database  deploy  storage
```

## 2. 服务器上创建配置

```bash
sudo cp /opt/piying-yunmu/deploy/.env.server.example /opt/piying-yunmu/.env.local
sudo vi /opt/piying-yunmu/.env.local
```

必填项：

```dotenv
DB_PASSWORD=给数据库账号 piying 设的强密码
DB_NAME=cloud_shadow_legacy
AI_API_KEY=sk-你的百炼Key
WECHAT_SECRET=公众平台「开发管理-开发设置」的 AppSecret
APP_TOKEN_SECRET=长随机串（可 openssl rand -hex 32 生成）
```

另外建议按下面值填写（Nginx 反代 + 新模型）：

```dotenv
AI_HOST=127.0.0.1
AI_TRUST_PROXY=1
AI_VISION_MODEL=qwen3-vl-plus
PIYING_IMAGE_PROVIDER=dashscope
PIYING_IMAGE_BASE_URL=https://dashscope.aliyuncs.com
PIYING_IMAGE_API_KEY=sk-与 AI_API_KEY 相同
PIYING_IMAGE_MODEL=qwen-image-2.1-pro
```

> `WECHAT_MOCK=0` 走真实微信接口；如果暂时没有 AppSecret，可临时改成 `1`（小程序端走 mock 登录/订阅演示）。

## 3. 一键安装

```bash
cd /opt/piying-yunmu/deploy
sudo bash install-server.sh
```

脚本会：装 MySQL 与 Node 20 → 启动 `mysqld` → 导入 `database/release/cloud_shadow_v2_full.sql`（建 `cloud_shadow_legacy` + `cloud_shadow_v2` 两库）→ 按 `.env.local` 创建数据库账号并授权 `cloud_shadow_legacy.*` → `npm install` → 安装并启动 `piying-yunmu` systemd 服务 → firewalld 放行 8788。
`app_user / app_subscribe_log / app_qr_scene` 由服务启动时 `ensureAppSchema` 自动建表（等价于 `server/sql/wechat_app.sql`）；若日志提示「用户库未初始化」，手动执行：

```bash
sudo mysql cloud_shadow_legacy < /opt/piying-yunmu/server/sql/wechat_app.sql
sudo systemctl restart piying-yunmu
```

## 4. 验证（服务器本机）

```bash
systemctl status piying-yunmu --no-pager
curl http://127.0.0.1:8788/healthz
curl http://127.0.0.1:8788/api/ai/health
```

## 5. 小程序端

`apps/uniapp/.env.local`（由你在本机手动改）：

```dotenv
VITE_API_BASE_URL=https://www.blsc.fjqwm.cn
VITE_MATERIAL_MODE=remote
VITE_MATERIAL_BASE=https://www.blsc.fjqwm.cn
```

然后重新构建（uni-app 用 `npm run build:mp-weixin`），开发者工具调试期可勾选「不校验合法域名」。

> 体验版/正式版必须 HTTPS 域名，并在微信公众平台「开发管理 → 开发设置 → 服务器域名」把 request/downloadFile 合法域名配置为 `https://www.blsc.fjqwm.cn`。

## 6. 常用维护

```bash
journalctl -u piying-yunmu -f          # 看日志
systemctl restart piying-yunmu         # 重启
du -sh /opt/piying-yunmu/storage       # 素材占用
sudo vi /opt/piying-yunmu/.env.local   # 改完 restart 生效
```

## 7. Nginx + HTTPS（域名已解析：www.blsc.fjqwm.cn → 8.159.148.98）

在服务器上：

```bash
sudo dnf install -y epel-release nginx certbot python3-certbot-nginx
sudo systemctl enable --now nginx
# Rocky 用 conf.d（不是 sites-available）
sudo cp /opt/piying-yunmu/deploy/nginx.conf /etc/nginx/conf.d/piying-yunmu.conf
sudo nginx -t && sudo systemctl reload nginx
# SELinux：允许 Nginx 反代到 127.0.0.1:8788（否则 502）
sudo setsebool -P httpd_can_network_connect 1
# firewalld 放行 80/443
sudo firewall-cmd --permanent --add-service=http --add-service=https && sudo firewall-cmd --reload
# 申请证书并自动改写 Nginx 为 443
sudo certbot --nginx -d www.blsc.fjqwm.cn
```

> certbot（HTTP-01）需要 80 端口能从公网访问：阿里云安全组与 firewalld 两处都要放行 80/443。
> `deploy/nginx.conf` 已写好 `/api/`（SSE 关闭缓冲 + 300s 超时）、`/images/`、`/videos/`、`/data/`、`/healthz` 的反代；其它路径返回 404。
> 证书就绪后确认 `.env.local` 里 `AI_HOST=127.0.0.1`、`AI_TRUST_PROXY=1`（8788 只监听本机，由 Nginx 对外）。

验证（本机 PowerShell，绕过本机系统代理）：

```powershell
curl.exe --noproxy "*" -sS https://www.blsc.fjqwm.cn/healthz
curl.exe --noproxy "*" -sS https://www.blsc.fjqwm.cn/api/ai/health
```

## 8. 已知注意事项

| 项 | 说明 |
| --- | --- |
| ICP 备案 | 上海 ECS：域名在 80/443 对外服务前需完成备案，否则会被阿里云拦截 |
| 数据库账号 | 脚本按 `.env.local` 的 `DB_USER/DB_PASSWORD` 创建账号并授权 `cloud_shadow_legacy.*` |
| SQL 是 fresh install | `cloud_shadow_v2_full.sql` 目标库已存在会失败；脚本检测到已存在则跳过导入 |
| 素材体积 | `storage/assets/legacy-import` 约 736MB，`images/` 是主体；上传慢可用 WinSCP 断点续传 |
| 8788 无鉴权 | 只有限流（AI 20 次/分/IP）；`AI_HOST=127.0.0.1` 时只让 Nginx 访问 |
| 两处防火墙 | 服务器 firewalld 与阿里云安全组都需要放行 80/443 |
