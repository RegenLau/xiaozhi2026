# SaiAdmin 6.x 纯前端 Mock 脚手架

这是一个保留 SaiAdmin 6.x 官方前端功能、用本地 Mock API 替代全部后端依赖的脚手架。适合产品原型、需求演示和前端开发，不包含 PHP、Webman、数据库、ORM 或生产后端。

## 基线与边界

- 前端来自 [`saithink/saiadmin6.x`](https://github.com/saithink/saiadmin6.x) 的 `saiadmin-artd`，快照提交为 `25f2736d38de21910f135da2be0e3fc2e182b5ad`。
- 保留动态菜单、系统管理、运维管理、工具、仪表盘和个人中心。小智后台不提供插件市场和官方文档的菜单入口。
- `.env` 继续使用 `VITE_ACCESS_MODE=backend`；菜单和权限由 Mock 的 `/core/system/menu` 与 `/core/system/user` 下发。
- 所有数据只保存在 Mock 进程内，重启后恢复初始数据。
- 旧仓库 `RegenLau/saiadmin-base` 未作为实现来源。

## 启动

环境要求：Node.js 22+、pnpm 10+。

首次克隆后，将 `.env.example` 复制为 `.env`，为 `VITE_LOCK_ENCRYPT_KEY` 填写本地锁屏专用的随机字符串。已有 `.env` 时保留原文件。前端配置会打包到浏览器，请勿填写真实账号密码或服务端密钥。

原型操作流程见[小智用药管理原型说明](docs/小智用药管理原型.md)。

```bash
pnpm install
pnpm dev:all
```

- 前端：<http://localhost:3006>
- Mock API：<http://127.0.0.1:3010>
- 健康检查：<http://127.0.0.1:3010/health>

登录信息：

- 用户名：`admin`
- 密码：`123456`
- 验证码：`1234`

也可以分别启动：

```bash
pnpm dev:mock
pnpm dev
```

## 已 Mock 的官方功能

- 登录、验证码、用户信息、动态菜单、权限和全局字典。
- 仪表盘统计、个人资料、密码、登录记录和操作记录。
- 用户、部门、角色、岗位、菜单和系统配置的查询与操作。
- 数据字典、附件与分类、登录/操作/邮件日志、服务监控、缓存和数据表维护。
- 代码生成的装载、设置、同步、预览、下载和生成动作。
- 定时任务、执行日志及手动运行。
- 本地插件、在线商店、商店登录、下载以及终端事件流。

上传、邮件、数据库维护、代码落盘和插件安装都是可交互模拟，不会写入真实外部系统。

## 数据链路

```text
Vue 页面 → src/api → Axios /api → Vite 代理 → mock-api（内存数据）
```

页面不读取 Mock fixture，也不根据开发环境自行返回假数据。未来接真实后端时，只需调整 `.env.development` 的 `VITE_API_PROXY_URL` 或生产网关；Vue 页面仍沿用同一套 API 契约。

## 验证

```bash
pnpm mock:check  # Mock 契约与行为测试
pnpm lint        # ESLint + Prettier
pnpm build       # TypeScript 检查 + 生产构建
pnpm check       # 依次执行全部检查
```

新增功能前阅读 [架构说明](./docs/architecture.md) 与 [功能开发流程](./docs/feature-workflow.md)。上游前端许可见 [`LICENSE`](./LICENSE)，官方前端目录规范见 [`SAIADMIN.md`](./SAIADMIN.md)。
