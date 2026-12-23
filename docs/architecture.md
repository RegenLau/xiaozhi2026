# 架构说明

## 目标

保留 SaiAdmin 6.x 官方前端体验，同时让整个项目只依赖 Node.js 本地环境。Mock API 模拟官方 HTTP 契约和必要的交互状态，但不承担生产后端职责。

## 分层

| 层   | 目录                      | 职责                         |
| ---- | ------------------------- | ---------------------------- |
| 页面 | `src/views/`              | 官方页面、交互与页面状态     |
| API  | `src/api/`、插件内 `api/` | 方法、路径、参数和返回类型   |
| HTTP | `src/utils/http/`         | Token、响应解包和错误处理    |
| Mock | `mock-api/src/`           | 路由契约、内存状态和初始数据 |

页面只调用 API 层。禁止页面直接导入 `mock-api`、读取 fixture，或使用 `import.meta.env.DEV` 绕过请求。

## 为什么保持 backend 权限模式

官方 6.x 默认使用动态菜单：登录后并行请求用户、字典和 `/core/system/menu`，再注册页面路由。项目保留 `.env` 中的 `VITE_ACCESS_MODE=backend`，由 Mock 返回与官方后端相同结构的菜单树。

这样能保留系统管理、运维管理、工具、插件市场、隐藏页面和按钮权限的官方行为。切换真实后端时也无需重新组织前端路由。

## API 契约

常规成功响应：

```json
{
  "code": 200,
  "message": "success",
  "data": {}
}
```

分页响应的 `data` 使用官方风格：

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "total": 20,
    "per_page": 10,
    "current_page": 1,
    "last_page": 2,
    "data": []
  }
}
```

文件下载返回 Blob，插件终端返回 `text/event-stream`。鉴权失败使用业务码 `401`，校验失败使用 `422`，未覆盖的路径返回 HTTP/业务码 `404` 并显示具体方法与路径。

## Mock 状态边界

- `mock-api/src/fixtures.js` 创建每次启动的初始状态。
- 新增、编辑、删除、移动、运行、安装等动作会修改当前进程内数据。
- Mock 服务重启即恢复，不写数据库和用户磁盘业务文件。
- 上传返回内嵌 SVG 资源；邮件、表维护、代码落盘和插件安装只模拟成功链路。
- Mock 不是安全实现，也不用于生产部署。

## 接入真实后端

开发环境修改 `.env.development` 的 `VITE_API_PROXY_URL`。生产环境保持 `VITE_API_URL=/api` 并配置同源网关，或改为完整 API 地址并处理 CORS。真实后端应兼容现有路径、请求方法和响应结构。
