# 局友团配置管理面板

React + TypeScript + Vite 界面，Node.js 运营服务。提供游戏管理、任务执行、人工审核、目录发布与规则配置。

![局友团运营工作台首页](docs/dashboard.png)

## 启动

首次使用请在模型配置中填写实际服务地址和密钥。可通过 AI_BASE_URL 指定初始网关地址。

需要 Node.js 22.12+（开发环境 Node.js 24）。

```sh
npm install
npm run password
npm run dev
```

打开 http://127.0.0.1:5173 。开发入口同时启动界面和配置服务（4310）。

生产运行：

```sh
npm run build
npm start
```

打开 http://127.0.0.1:4310 。端口仅监听本机。

## 配置与范围

- 保存按钮通过本地 API 写入 `data/config.json`，刷新和服务重启后保留。文件首次启动自动创建，已加入 Git 忽略。
- 四项示例规则保存在 `server/defaults.example.json`，本地可用 `server/defaults.json` 覆盖，首次启动初始化为平台配置，后续由后台独立维护。
- 四项规则连接运营任务；每个任务记录已保存的规则快照、网关参数、输入与输出。
- 游戏数据独立存放于运营数据文件，支持手动编辑和 JSON 导入。
- 模型 API Key 单独存放于受保护的数据目录，不进入规则配置、任务快照或前端源码。
- 最近 20 个旧版本保存在同一配置文件中；恢复操作先载入草稿，再显式保存为新版本。
- JSON 导出包含当前草稿，不含历史；导入先载入草稿，服务端保存时再次校验。
- 多页面同时编辑有版本冲突检查，避免旧页面覆盖新配置。写入使用临时文件和原子重命名。
- 入口使用共享密码；页面通过服务端会话验证后加载配置，配置 API 同样要求认证。无多人账号。登录后固定有效 7 天。会话摘要保存在 DATA_DIR/sessions.json，重启和部署保留登录。主动退出或更换密码并重启后失效。
- 密码以随机盐 + scrypt 哈希保存在 `data/auth.json`（Git 忽略，权限 600）。运行 `npm run password` 可交互修改密码，再重启服务生效。
- 登录 cookie 为 HttpOnly、SameSite=Strict；当前仅监听 HTTP 回环地址，若以后部署 HTTPS，应在 HTTPS 服务中启用 Secure cookie。
- 单个来源连续 5 次认证失败后限制重试，15 分钟后解除。

## 开发

`src/App.tsx` 页面与交互；`src/App.css` 响应式布局；`src/types.ts` 配置类型；`server/index.mjs` 本地 API 和持久化；`server/dev.mjs` 开发进程入口。

```sh
npm run check
```

配置 API：登录后 GET `/api/config` 返回配置和会话 CSRF token；PUT `/api/config` 接收完整配置和 `X-CSRF-Token`，revision 必须匹配。新版本由服务端递增。服务端校验规则内容与正文长度。

## 实现依据

- React 状态使用不可变对象更新：[useState 官方文档](https://react.dev/reference/react/useState#updating-objects-and-arrays-in-state)。
- 构建及本地开发依据 [Vite 官方指南](https://vite.dev/guide/)。
- 表单使用可见 label、原生 required / min / max 约束与提交后状态提示，依据 Modern Web Guidance 的 forms 指南。

认证验证：`npm test` 覆盖密码哈希、会话到期、退出失效与错误重试限制。登录表单依据 Modern Web Guidance `autofill-sign-in-form`，使用 `autocomplete="current-password"`、原生 required 和密码可见性按钮。哈希参考 [Node crypto](https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback)，cookie 参考 [MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie)。

## 线上部署

入口： https://gameparty.lpxz.work

部署前请替换 deploy 下的示例域名。源码在本机，构建产物上传至 `/opt/gameparty-admin/releases/<release>`，`current` 指向运行版本。独立 Node.js 24 位于 `/opt/gameparty-admin/runtime`，不修改服务器全局 Node。

- systemd：`gameparty-admin.service`，专用用户 `gameparty-admin`，开机启动及异常重启。
- Nginx：`/etc/nginx/conf.d/gameparty.lpxz.work.conf`，HTTPS 反代至 `127.0.0.1:4310`；证书由 Certbot 续期。
- 数据：`/var/lib/gameparty-admin/config.json`，密码哈希：`/var/lib/gameparty-admin/auth.json`。后续发布不要覆盖这两个文件。
- 生产环境：`PUBLIC_ORIGIN=https://gameparty.lpxz.work`、`DATA_DIR=/var/lib/gameparty-admin`、`TRUST_PROXY=1`。只信任来自回环地址的 Nginx `X-Real-IP`，公网会话 cookie 强制 Secure。
- 状态：`systemctl status gameparty-admin`；日志：`journalctl -u gameparty-admin`。
- 回滚：把 `current` 重新指向上一发布目录，再执行 `systemctl restart gameparty-admin`。数据目录独立保留。
- 修改线上密码：在服务器执行 `cd /opt/gameparty-admin/current && DATA_DIR=/var/lib/gameparty-admin /opt/gameparty-admin/runtime/bin/node server/set-password.mjs`，再重启服务。

`deploy/` 保存首次部署脚本和 systemd/Nginx 配置。首次部署脚本固定发布编号，仅作为首次上线记录；后续使用新发布编号并保留线上数据。

## 第一期运营功能

新增游戏列表、游戏编辑、JSON 导入、流程任务、人工审核、审核前后对比、批量发布与发布记录。首次初始化从 `server/catalog-baseline.json` 导入原 App 的 24 个游戏作为初始线上目录。此文件只用于首次迁移，重复部署不会覆盖现有运营数据。

运营状态、任务与发布版本位于 `DATA_DIR/operations.json`，模型设置位于 `provider.json`，API Key 位于 `provider-secret.json`。所有文件均在已有受保护数据目录。仅适用于单服务实例；请备份整个 DATA_DIR。

后台“模型参数”可填写 API Key 并选择文本及审核模型。服务使用截图中的火山引擎 Base URL 与 Chat Completions。图片生成模型需单独配置；截图未提供，默认留空。Key 字段为空会保留原 Key，读取接口及任务快照不返回 Key。真实模型可用性需配置实际 Key 后验证。

任务类型：文本流程（生成→审核）、完整流程（文本→图片）、单步执行及人工提审。AI 输出必须满足结构校验；自动审核未通过时不进入人工通过态。任务中记录规则版本、完整规则原文、模型设置、输入、输出、用量与错误。重试沿用快照，跳过成功步骤。

审批通过只更新后台内容。发布将当前审核通过的内容合并到上一正式目录，随后 `/catalog/current.json` 对外可见。再次编辑不会立即影响已发布目录。完整发布版本可在“发布记录”导出。

### App 集成接口（本次不修改 App 源码）

`GET https://gameparty.lpxz.work/catalog/current.json` 返回：

```json
{"schemaVersion":1,"version":1,"publishedAt":"ISO-8601","games":[{"id":"...","name":"...","players":"3-4","type":"No Props","tags":[],"rules":[],"voiceScript":[]}]}
```

字段保留当前 App Game 模型的键及枚举，可附带 playerMin/playerMax、cardDescription、detailIntro、duration、preparation、tips、softRules、gameTools、homepageImage/detailImage。消费者应按 version 识别更新、校验 schemaVersion/唯一 ID，保留最近一次有效目录，网络错误时回退。网站只发布目录，不保证现有 App 已接入。

### 运营 API

所有 `/api/` 接口均需登录，写入均需 `X-CSRF-Token`。

- `GET /api/operations`：游戏、任务、审核及发布记录，模型设置（无密钥）。
- `POST /api/games`：新增完整 Game 对象；`PUT /api/games/:id`：`{content, revision}`。
- `POST /api/games/import`：`{games: Game[]}`，整个批次校验，重复项拒绝，不覆盖。
- `POST /api/tasks`：`{gameId, revision, kind}`；`POST /api/tasks/:id/retry` 重试。
- `POST /api/tasks/:id/review`：`{decision:"approve"|"reject",note}`，退回需意见。
- `POST /api/releases`：`{gameIds, revisions:{id:revision},note?}`；`GET /api/releases/:id/catalog` 导出历史目录。
- `POST /api/media`：上传 PNG 二进制（最大 8 MiB、4096 × 4096），返回私有图片地址；界面接受 PNG/JPG/WebP，解码后统一为 PNG。图片存放于 `DATA_DIR/media`，保存游戏后关联，审核发布后才对外可见。
- `PUT /api/provider`：保存网关、模型、参数和可选 apiKey。Key 仅写入独立密钥文件。
- `GET /catalog/current.json` 和已发布的 `/catalog/media/:name` 为公开读取接口。

`npm test` 包括认证、状态迁移、失败重试、并发冲突、发布隔离、持久化与 HTTP 全流程测试。详见 docs/decisions/001-operations-workflow.md。

网站更新脚本：`deploy/update-server.sh <新发布编号>`，先备份 DATA_DIR，校验服务用户的代码读取权限，再切换 current；健康检查失败时回退代码。
