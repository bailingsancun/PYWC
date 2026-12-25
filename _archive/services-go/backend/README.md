# Cloud-Shadow Go Backend

> **归档（2026-11-18）**：Go V2 后端已停止投入，整体移至 `_archive/`。当前交付为 `apps/uniapp` + `server/`（Node），见根 `README.md`。

状态：Internal 里程碑已可运行。

该目录是 V2 后端的唯一目标位置。当前实现包括 Fx/Gin 进程、OpenAPI strict server、SQLC、Identity、Knowledge、Assets、健康检查和 local 邮箱适配器；不会调用冻结的 Java V1 服务。

## 本地启动

先执行不可变 migration `database/migrations/004_add_email_verification_challenge.sql`，然后只通过环境变量提供数据库密码：

```powershell
$env:CLOUD_SHADOW_DB_PASSWORD = '<本机密码>'
$env:CLOUD_SHADOW_HTTP_ADDR = '127.0.0.1:8080'
$env:CLOUD_SHADOW_WEB_BASE_URL = 'https://cloudshadow.test'
go run ./cmd/api
```

- API：`https://cloudshadow.test/api/v2`
- Liveness：`https://cloudshadow.test/healthz`
- Readiness：`https://cloudshadow.test/readyz`
- Go 内部上游：`http://127.0.0.1:8080`
- local 验证消息：`.local/mailbox/*.json`

Nginx 在 443 终止 TLS，Go 不直接持有本地证书。Refresh Cookie 依据 HTTPS Web 基址强制 `Secure`；非 local 环境还必须显式配置至少 32 字符的 JWT secret 和 SMTP。仅隔离排错时才允许给 Go 同时配置能够配对的证书和私钥来启用直连 HTTPS。

## 素材存储

V2 Assets 运行时只读取项目级 `storage/assets`。首次启动或旧素材有变更时执行：

```powershell
pwsh -NoProfile -File scripts/sync-asset-storage.ps1
```

脚本只复制并逐文件校验 SHA-256，不移动或删除 `素材/` 与冻结的旧站来源文件。生产部署可用 `CLOUD_SHADOW_ASSET_STORAGE_ROOT` 指向持久磁盘，但目录内必须保持 `library/` 与 `legacy-import/` 两个前缀。数据库中的 `visibility_code` 表示产品发布/审核范围；素材权利状态由 `license_code`、`rights_statement` 和 `rights_decision` 独立记录，两者不得互相推导。

## 163 SMTP

本地未配置 SMTP 时继续写入 `.local/mailbox`；配置完整 SMTP 后会自动发送真实验证邮件。可在 Git 已忽略的 `.env.local` 中配置：

```dotenv
CLOUD_SHADOW_SMTP_ADDR=smtp.163.com:465
CLOUD_SHADOW_SMTP_USERNAME=your-account@163.com
CLOUD_SHADOW_SMTP_PASSWORD=your-163-client-authorization-code
CLOUD_SHADOW_SMTP_FROM=your-account@163.com
CLOUD_SHADOW_SMTP_TLS_MODE=implicit
```

密码项必须使用 163 邮箱设置中生成的客户端授权码，不能使用邮箱登录密码。`一键启动后端.bat` 会读取 `services/backend/.env.local`；进程环境变量优先于文件内容。局域网开发时，验证链接仍指向 `CLOUD_SHADOW_WEB_BASE_URL`，收件设备需要能够访问该局域网 HTTPS 地址。

## Bootstrap

不提供默认账号或默认密码。密码只从 stdin 读取：

```powershell
$env:CLOUD_SHADOW_DB_PASSWORD = '<本机密码>'
'<一次性强密码>' | go run ./cmd/cloudshadowctl users bootstrap `
  --email editor@example.test `
  --display-name '内容编辑' `
  --roles editor,reviewer `
  --password-stdin
```

## 生成与验证

```powershell
pwsh -NoProfile -File scripts/verify-generated.ps1
go test ./...
go vet ./...
```

`openapi/v2.yaml` 是唯一 API 契约。Go 按 Identity、Knowledge、Assets tag 生成 strict server，Web 从同一文件生成 TypeScript 类型。
