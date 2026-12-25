# Cloud-Shadow Web

> **归档（2026-11-18）**：该工程不在「皮影云幕」参赛交付范围，仅作历史参考。当前交付为 `apps/uniapp` + `server/`，见根 `README.md`。

React 19 + TypeScript 5.9 + Vite + MUI 的 Internal Web。产品首页保持独立 scrollytelling，文化档案、认证和账号页使用统一 AppShell。

```powershell
npm install
npm run dev
```

开发调试由 Nginx 统一提供 HTTPS。Vite 仅监听 `127.0.0.1:5174` HTTP，
Go 仅监听 `127.0.0.1:8080` HTTP：

- 本机与局域网：`https://cloudshadow.test`
- IP 诊断入口：`https://<LAN-IP>`
- Vite 内部上游：`http://127.0.0.1:5174`
- 仅在隔离排错时直连 Vite HTTPS：`npm run dev:https`

推荐从仓库根目录运行 `一键启动前端.bat web`，启动器会检查当前局域网 IP 是否包含在证书 SAN 中，并启动或重载官方 Nginx。

所有前后端请求统一通过 `src/api/request.ts`。`VITE_API_BASE_URL` 定义浏览器请求基址，默认使用同源 `/api/v2`；`VITE_PROXY_TARGET` 仅定义 Vite 内部代理到 `http://127.0.0.1:8080`。服务密钥不得填写在 Web 环境文件中。

```powershell
npm run generate:api
npm run typecheck
npm test
npm run build
```

Access Token 仅保存在内存。页面启动通过 HttpOnly Refresh Cookie 恢复登录；统一请求层负责附加认证、携带 Cookie，并将并发 401 合并为一次 session renewal。
