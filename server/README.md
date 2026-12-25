# 皮影云幕 服务端（AI + 小程序应用接口）

> 根目录提供一键脚本：`demo-start.cmd`（启动）、`demo-stop.cmd`（停止）、`demo-verify.cmd`（自检）、`demo-all.cmd`（全套）；完整说明见 [演示说明.md](../演示说明.md)。

本目录是从 `D:\PiYingGameWeb\server` 迁入的独立 Node 服务，同一端口（默认 8788）同时提供：

| 前缀 | 能力 |
| --- | --- |
| `/api/ai/*` | RAG 问答、多 Agent 导览、识图、AI 出题、照片转皮影 |
| `/api/app/*` | 微信登录、用户信息、带参小程序码、订阅消息 |
| `/api/v1/*` | 页面数据（每日一赏/题库/工序/历史/流派/互动素材），原 shim 迁入 |
| `/images/**` 等 | 素材静态托管（原 Web Vite 的 `/images` 中间件迁入） |

- 入口：`src/ai-server.js`（`/api/app` 由 `src/app/router.js` 承接）
- 依赖：Node.js >= 18、MySQL 8、`mysql2`
- 模型：阿里云百炼 Qwen（OpenAI 兼容模式），文本 `qwen-plus`、视觉 `qwen-vl-max`

## 1. 目录结构

```text
server/
├─ package.json
├─ .env.example          配置模板（复制到【工作区根目录】.env.local）
├─ start-ai.cmd          Windows 双击启动
├─ sql/wechat_app.sql    小程序用户三张表（启动时也会自动建）
└─ src/
   ├─ ai-server.js       HTTP 入口：/api/ai + /api/app 分发、SSE、限流、安全闸门
   ├─ env.js             配置加载（.env.local > .env > 进程环境变量）
   ├─ db.js              AI 只读连接池（强制 SELECT）
   ├─ envelope.js        {code,message,data} 响应体
   ├─ ai/                RAG / Agent / 多模态 / 出题 / 安全（12 个模块）
   ├─ legacy/            v1 页面数据端点（原 shim 迁入）：endpoints.js + router.js
   └─ app/
      ├─ router.js       /api/app 路由（登录/用户/二维码/订阅）
      ├─ wechat.js       微信接口（code2session / access_token / 小程序码 / 订阅消息）
      ├─ token.js        登录态自签 token（HMAC-SHA256）
      └─ db.js           小程序用户可写连接池 + 建表
```

## 2. 启动

```powershell
# 1. 配置（复制到工作区根目录，不是 server/ 里）
Copy-Item server\.env.example .env.local
notepad .env.local
#   DB_PASSWORD=你的MySQL口令
#   DB_NAME=cloud_shadow_legacy      （导入过完整 SQL 用这个；原 Web 库则写 deepseek）
#   AI_API_KEY=sk-百炼Key
#   WECHAT_APPID=/WECHAT_SECRET=      （暂时没有可留空 → 自动 mock）
#   SUBSCRIBE_TEMPLATE_QUIZ=          （暂时没有可留空 → 前端不显示订阅按钮）

# 2. 装依赖并启动
cd server
npm install
node src\ai-server.js
```

或双击 `server\start-ai.cmd`。

启动成功日志：

```text
[ai] 语料 50 chunk，检索模式 keyword；知识快照 regions=34 craft=8 history=8
[ai] LLM 已配置（chat/qwen-plus）
[ai] 视觉模型 qwen-vl-max
[app] 用户库就绪；微信登录 mock（未配置 AppID/Secret）
[ai] 监听 http://0.0.0.0:8788/api/ai
[v1] 页面数据端点 /api/v1/* 已挂载（每日一赏/题库/工序/历史/流派/互动素材）
[static] 素材根 D:\PiYingGameWeChat\storage\assets\legacy-import
```

### 2.3 选哪个库 / Access denied 怎么办

三套库都能跑本服务：

| 库 | 来源 | 说明 |
| --- | --- | --- |
| `deepseek` | 原 Web 项目的 legacy 库（约 26 表） | **最快**：v1 七端点与 AI 知识快照都兼容；该账号通常有 ALL PRIVILEGES |
| `cloud_shadow_legacy` | `database/release/cloud_shadow_v2_full.sql` 建的 legacy 库 | **推荐**：业务表（`shadow_*` / `app_common_image` / `quiz_questions`…）都在这里 |
| `cloud_shadow_v2` | 同一份 SQL 建的 V2 库 | ❌ **不能用于本服务**：只有新设计表，没有 `shadow_*` 等业务表 |

> `cloud_shadow_v2_full.sql` 是 **fresh install** 脚本，会执行 `CREATE DATABASE`，目标库已存在时会失败——先判断再导入。

报 `Access denied for user ... to database 'cloud_shadow_v2'` 时（库不存在或无权限都报这句）：

```powershell
# 1) 先看有哪些库（会提示输入密码）
mysql -u deepseek -p -e "SHOW DATABASES;"

# 2A) 如果有 deepseek 库 → 最省事：把工作区根 .env.local 的 DB_NAME 改成 deepseek，重启服务
# 2B) 如果只有 cloud_shadow_v2 → 它没有业务表，按 2C 导入一份 legacy 结构后再用 cloud_shadow_legacy
# 2C) 如果两个都没有 → 用 root 导入（会建 cloud_shadow_legacy + cloud_shadow_v2），并给账号授权
mysql -u root -p < database\release\cloud_shadow_v2_full.sql
mysql -u root -p -e "GRANT ALL PRIVILEGES ON cloud_shadow_legacy.* TO 'deepseek'@'%'; FLUSH PRIVILEGES;"
# 之后 .env.local 写 DB_NAME=cloud_shadow_legacy
```

### 2.4 一键自检

双击 `server\verify-server.cmd`（服务需已启动），会依次检查 `/healthz`、`/api/app/config`、`/api/ai/health`、`/api/v1/daily-appreciations/random`、`/api/v1/regions/by-name?name=陕西`。

## 3. 端点

### 3.1 AI（对小程序 `apps/uniapp/api/ai.js`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/ai/health` | 配置/检索/Agent/多模态/安全状态 |
| POST | `/api/ai/ask` | RAG 问答（SSE：sources/delta/done） |
| POST | `/api/ai/narrate` | 按地区/页面生成讲解（SSE） |
| POST | `/api/ai/agent` | 多 Agent 工具调用（SSE：step/tool_call/tool_result/navigate/delta/done） |
| POST | `/api/ai/vision` | 识图讲解（SSE，需视觉模型） |
| POST | `/api/ai/quiz` | AI 动态出题（JSON，失败回落 curated 种子题） |
| POST | `/api/ai/piying` | 照片转皮影（JSON；无图像模型时 `procedural`） |

### 3.2 小程序应用（对 `apps/uniapp/api/app.js`）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/app/config` | mock 状态、AppID 是否配置、订阅模板 ID |
| POST | `/api/app/auth/login` | `{code}` → `{token, user, mock}`；code 来自 `uni.login` |
| GET | `/api/app/auth/me` | 校验 token 并返回用户 |
| POST | `/api/app/auth/profile` | 更新昵称/头像（可选） |
| GET | `/api/app/qr?scene=r-shaanxi&width=280&env=develop` | 小程序码图片（PNG；mock 时 SVG 占位） |
| GET | `/api/app/qr?mine=1` | 个人入馆码（需登录） |
| POST | `/api/app/notify/subscribe` | `{kind:'quiz'|'event', page, data}` → 发送订阅消息 |

### 3.3 v1 页面数据（原 shim 迁入，供 `apps/uniapp` 页面使用）

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/v1/assets/common` | 全局图片 key → 相对路径 |
| GET | `/api/v1/daily-appreciations/random?region=` | 每日一赏（地区内随机；无专属藏品回落全库并带 `regionMatched=false`） |
| GET | `/api/v1/quiz/questions/random?limit=5` | 展馆题库 |
| GET | `/api/v1/craft-process/steps` | 八道工序 |
| GET | `/api/v1/history/timeline` | 历史时间轴 |
| GET | `/api/v1/regions/by-name?name=陕西` | 地域流派档案（两级匹配；无数据返回对象而非 404） |
| GET | `/api/v1/interactive-materials/random?limit=6` | 互动影偶 |

字段名与原 shim 完全一致（camel/snake 双写保持原样），小程序页面零改动即可从 8787 切到 8788。

### 3.4 数据表

`app_user`（统一身份，openid 唯一）、`app_subscribe_log`（订阅发送记录）、`app_qr_scene`（场景码）。
启动时自动 `CREATE TABLE IF NOT EXISTS`；数据库账号无建表权限时手动执行：

```powershell
mysql -u<user> -p <dbname> < server/sql/wechat_app.sql
```

## 4. Qwen 配置

```dotenv
AI_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
AI_API_KEY=sk-xxx
AI_FORMAT=chat
AI_MODEL=qwen-plus          # 文本 / Agent / 出题
AI_VISION_MODEL=qwen-vl-max # 识图 / 照片转皮影的人物门禁
```

| 能力 | Qwen 下表现 |
| --- | --- |
| 问答 / Agent 工具调用 / 出题 | ✅ 真实流式 + Function Calling |
| 识图 `/vision` | ✅ 走 `qwen-vl-max`（前提：`AI_FORMAT=chat`） |
| embedding | 可选：`AI_EMBEDDING_*` 填 DashScope 的 `text-embedding-v3` 即可升级向量检索 |
| 图像生成 `/piying` | ✅ 可选 `qwen-image`（`PIYING_IMAGE_PROVIDER=dashscope`）；留空时返回 `procedural`，由小程序本地合成 15 个可动部件 |

### 4.1 图像生成：qwen-image（可选）

```dotenv
PIYING_IMAGE_PROVIDER=dashscope
PIYING_IMAGE_BASE_URL=https://dashscope.aliyuncs.com
PIYING_IMAGE_API_KEY=sk-与文本模型同一个百炼 Key
PIYING_IMAGE_MODEL=qwen-image
PIYING_IMAGE_SIZE=1328*1328
```

- 协议：`POST /api/v1/services/aigc/multimodal-generation/generation`（同步返回图片 URL，服务端下载并转 dataURL）
- 前提：百炼控制台已开通 Qwen-Image 图像生成；未开通会在服务端日志打印 `[piying] qwen-image 上游错误 ...`
- 也可接 OpenAI 兼容图像服务：`PIYING_IMAGE_PROVIDER=openai` + `PIYING_IMAGE_BASE_URL=.../v1`
- 未配置任何图像服务时，`/api/ai/piying` 返回 `provider: "procedural"`，小程序端用本地合成器产出 15 个可动部件

## 5. 微信能力与降级

| 能力 | 未配置 AppID/Secret 时 |
| --- | --- |
| 登录 | `mock` openid（响应 `mock:true`），小程序仍能跑通流程 |
| 小程序码 | 返回 SVG 演示占位，前端显示"演示模式"提示 |
| 订阅消息 | 发送返回 `mock`，前端弹授权但不会真实下发 |

配置真实 AppID/Secret 后（`WECHAT_MOCK=0`）：

1. **登录**：`/sns/jscode2session` 换 openid → 写 `app_user` → 自签 token（`APP_TOKEN_SECRET` 请改成固定随机串，否则重启后登录态失效）。
2. **小程序码**：`/wxa/getwxacodeunlimit`，`scene` 上限 32 字符，`page` 是 `pages-v2/entry/entry`；开发期 `env=develop`，正式包改 `env=release`（并确认该页已发布）。
3. **订阅消息**：模板需在微信公众平台「订阅消息」申请，把模板 ID 填入 `SUBSCRIBE_TEMPLATE_QUIZ` / `SUBSCRIBE_TEMPLATE_EVENT`；发送接口要求 `miniprogram_state` 与当前环境匹配（develop/trial/formal）。

## 6. 部署到云服务器（无域名阶段）

1. 服务器装 Node 18+、MySQL 8，导入 `database/release/cloud_shadow_v2_full.sql`，`.env.local` 的 `DB_NAME` 写 `cloud_shadow_legacy`（业务表在这个库）；
2. 上传 `server/`（不含 node_modules），`npm install --omit=dev`；
3. `.env.local` 里 `AI_HOST=0.0.0.0`、`WECHAT_APPID/SECRET` 填真实值；
4. systemd 或 pm2 守护：`node src/ai-server.js`；
5. 小程序端 `VITE_API_BASE_URL=http://<服务器IP>:8788`，开发者工具「详情 → 本地设置」勾选**不校验合法域名**（体验版/正式版仍必须 HTTPS 域名）。

买域名后：Nginx 443 反代 8788，配 `AI_TRUST_PROXY=1` 与 `AI_ALLOWED_ORIGINS`，再到微信后台配置 request/downloadFile 合法域名。

> 安全：服务本身无用户级鉴权，只有限流（AI 20 次/分/IP、登录 30 次/分/IP）；公网暴露前建议限制来源或加反代鉴权。

## 7. 当前不做

- Go 后端（`services/backend`）与微信云开发：按用户要求暂不实现，本服务不依赖它们。
- 支付、会员、物流等交易能力：不在最小闭环内。
