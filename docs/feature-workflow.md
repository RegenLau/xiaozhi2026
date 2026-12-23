# 功能开发流程

新增业务功能时，完成一条可验证闭环：

```text
用户任务 → 官方组件页面 → API 契约 → Mock 路由与状态 → 动态菜单 → 浏览器验收
```

## 1. 先定义用户任务和接口

列出每个可见动作对应的方法、路径、参数、成功数据和错误状态。SaiAdmin 常用约定：

| 动作 | 方法     | 路径示例                           |
| ---- | -------- | ---------------------------------- |
| 查询 | `GET`    | `/app/<module>/<business>/index`   |
| 新增 | `POST`   | `/app/<module>/<business>/save`    |
| 编辑 | `PUT`    | `/app/<module>/<business>/update`  |
| 删除 | `DELETE` | `/app/<module>/<business>/destroy` |

表格分页使用 `page`、`limit`，删除统一传 `{ "ids": [1, 2] }`。保持 `{ code, message, data }` 响应，不在页面里适配第二套 Mock 格式。

## 2. 遵守官方目录结构

```text
src/views/plugin/<module>/
├── api/
│   └── <business>.ts
└── <business>/
    ├── index.vue
    └── modules/
        ├── table-search.vue
        └── edit-dialog.vue
```

- `index.vue` 负责列表和页面编排。
- `table-search.vue` 负责筛选表单。
- `edit-dialog.vue` 负责新增/编辑校验与提交。
- API 函数集中声明路径，页面不直接拼接接口 URL。

## 3. 复用官方交互

优先使用 SaiAdmin `Art*` / `Sa*` 组件，再使用 Element Plus。标准列表复用 `useTable`、`ArtTableHeader`、`ArtTable`；字典复用 `SaSelect`、`SaRadio` 和 `saiType: 'dict'`。不要引入第二套 UI 库或重做已有基础组件。

## 4. 实现 Mock 行为

- 初始数据放在 `mock-api/src/fixtures.js`。
- 路由放在 `mock-api/src/app.js`，并经过统一 Token 鉴权。
- 查询至少支持页面实际使用的筛选、排序和分页。
- 写操作修改内存状态，后续查询要能看到结果。
- 上传、下载、事件流等特殊响应保持页面期望的数据类型。
- 不引入数据库、ORM、PHP 或真实外部服务。

## 5. 注册动态菜单

默认是 `backend` 模式。新页面需在 Mock 菜单初始数据中增加唯一的 `name`、`path`、`component` 和 `meta` 来源字段，组件路径必须能被 `src/router/core/ComponentLoader.ts` 找到。按钮权限可增加 `type: 3` 的菜单记录；演示管理员默认拥有 `buttons: ['*']`。

## 6. 验收

交付前至少完成：

- `pnpm mock:check`、`pnpm lint`、`pnpm build` 全部通过。
- 登录后能从动态菜单进入新增页面。
- 首次加载、筛选、重置、写操作和删除链路工作。
- 浏览器没有缺失组件、404 API、未处理异常或控制台报错。
- 页面没有直接导入 Mock 数据，也没有开发环境分支。
- 关键任务在常见桌面尺寸下可完成；涉及移动端时再补 375px 验收。
