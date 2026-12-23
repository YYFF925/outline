# API Contract: Additive `Document.summary` & Existing Endpoint Reuse

**Feature Branch**: `custom` | **Date**: 2026-12-02 | **Spec**: [../spec.md](../spec.md) | **Data Model**: [../data-model.md](../data-model.md)

本契约定义两类接口规范：
1. 依据宪法 v1.1.1 Principle II 例外条款，对已有 `documents.summary` 列进行的唯一增量 API 写入开放；
2. 个人知识门户全部业务动作对 Outline 既有 RPC API 与前端 Store 方法的复用矩阵。

---

## 1. 增量 API：`Document.summary` 更新契约（仅限 `documents.update`）

依据宪法 v1.1.1 Principle II 与 `Clarification 2026-11-25`（“仅在更新操作中增量开放写入”），**`POST /api/documents.create` 与 `presentDocument` 响应结构保持 100% 原样不变**，仅在既有 `POST /api/documents.update` 端点增量接收可选 `summary` 字段。

### 1.1 `POST /api/documents.update`（增量可选字段）

- **Request Body 增量字段**：
  ```ts
  summary?: string | null; // z.string().trim().max(DocumentValidation.maxSummaryLength).nullish()
  ```
- **行为契约**：
  - **未传 `summary`（`undefined`）**：保持数据库原 `summary` 不变（包括实时协作编辑或仅改标题时，绝不覆盖独立简介）。
  - **传入非空字符串**：去除首尾空白后写入 `documents.summary`（上限 `DocumentValidation.maxSummaryLength = 1000` 个 Unicode 码位）。
  - **传入 `""` 或 `null`**：将 `documents.summary` 清空为 `null`。
- **Response `data`**：保持 `presentDocument` 原有条件输出逻辑不变（非空时返回 `res.summary = document.summary`，为空时省略以不改变既有 API 响应结构）。前端调用 `doc.save({ summary: null })` 时，通过 `app/models/base/Model.ts:216`（`Object.assign({}, params, model)`）自动保留本地 `summary: null` 状态。
- **新建带简介文档的调用方式**：新建分类（带说明）或知识单元（带独立简介）时，前端先调用 `documents.create(...)`，若用户输入了非空 `summary`，紧接着调用 `doc.save({ summary })` 写入。

### 1.2 精确变更文件清单（仅 3 个后端文件 + 1 个前端 Model）

| 文件路径 | 符号 / 位置 | 增量变更内容 |
|---|---|---|
| `server/models/Document.ts` | `summary` 属性（L348-354） | 补充 `@AllowNull`，类型放宽为 `summary: string \| null` |
| `server/routes/api/documents/schema.ts` | `DocumentsUpdateSchema`（L392+） | 增加 `summary: z.string().trim().max(DocumentValidation.maxSummaryLength).nullish()`（不修改 `DocumentsCreateSchema`） |
| `server/commands/documentUpdater.ts` | `Props`（L8-41）& `documentUpdater` | 增加 `summary?: string \| null`，透传至 `document.fill({ ..., summary: summary === "" ? null : summary })` |
| `app/models/Document.ts` | `Document` 类字段 | 新增 `@Field @observable summary: string \| null = null` |

---

## 2. 既有 Outline API 与 Store 复用矩阵

门户层禁止新增自定义后端路由；以下全部能力直接调用 Outline 既有接口与 MobX Store：

| 门户场景 / 操作 | 后端 API 端点 | 请求参数要点 | 前端 Store / Model 调用 |
|---|---|---|---|
| **首页：继续阅读** | `POST /api/documents.viewed` | `{ sort: "updatedAt", direction: "DESC", limit: 4 }` | `documents.fetchRecentlyViewed()` / `documents.recentlyViewed` |
| **首页 / 三栏页：收藏与列表** | `POST /api/stars.list` / `stars.create` / `stars.delete` | `{ documentId }` 或 `{ id }` | `stars.fetchPage()`、`doc.star()` / `doc.unstar()` |
| **首页 / 顶栏：领域（文集）列表与新建/编辑/删除/排序** | `POST /api/collections.list` / `create` / `update` / `delete` / `move` | `collections.create({ name, data })`；`collections.move(id, index)` | `collections.fetchPage()`、`collections.create/update/delete/move` |
| **领域页：加载目录骨架与正文/摘要** | `POST /api/collections.documents` + `POST /api/documents.list` | `{ id: collectionId }`；`{ collectionId, limit: 100, offset }` | `collection.fetchDocuments()` + `documents.fetchPage({ collectionId })` |
| **分类 / 知识单元 / 子文档：新建与独立简介编辑** | `POST /api/documents.create` / `documents.update` | 新建传 `{ title, collectionId, parentDocumentId, data, publish: true }`；若带非空简介则补调 `documents.update({ id, summary })` | `documents.create(..., { publish: true })` → 按需 `doc.save({ summary })` / `doc.save({ title, summary })` |
| **同级拖拽排序（分类 / 单元卡片 / 树节点）** | `POST /api/documents.move`（分类与单元卡片按需调用 `collections.update`） | `{ id, collectionId, parentDocumentId, index }`；若 `fromIndex < toIndex` 传 `index = toIndex + 1` 抵消服务端移除原位置的偏移，否则传 `toIndex`。仅分类和单元卡片拖动前需切换为索引排序。 | 单元内章节直接调用 `documents.move(...)` 并重新获取文档树，保留领域的排序设置。 |
| **章节入库** | `POST /api/documents.create` 或 MCP 的 `create_document` | `{ parentDocumentId, title, text, publish: true, index }`，位置从 0 开始，非个人领域中单元及其子孙下未指定时追加到末尾。 | 按 [入库技能第三节](../../../.agents/skills/outline-manager/SKILL.md) 回读并核验顺序。 |
| **移动到…（单元跨领域或分类 / 文档跨单元）** | `POST /api/documents.move` | `{ id, collectionId, parentDocumentId }`，移动单元时依次为单元、目标领域、目标实体分类的 ID | `documents.move({ documentId, collectionId, parentDocumentId })` |
| **创建副本（含下级子文档树）** | `POST /api/documents.duplicate` | `{ id, recursive: true, collectionId?, parentDocumentId? }` | `documents.duplicate(doc, { recursive: true })`，返回新副本并跳转 |
| **归档 / 软删除 / 永久删除** | `POST /api/documents.archive` / `documents.delete` | `{ id }`；永久删除传 `{ id, permanent: true }` | `doc.archive()` / `doc.delete({ permanent })` |
| **草稿箱 / 归档 / 回收站列表与计数** | `POST /api/documents.drafts` / `archived` / `deleted` | `{ limit, offset }` | `documents.fetchDrafts` / `fetchArchived` / `fetchDeleted` |
| **回收站恢复 / 清空回收站** | `POST /api/documents.restore` / `documents.empty_trash` | `restore({ id, collectionId })`（原父类失效时降级首个活跃 `collectionId`）；`empty_trash` 需管理员权限 | `doc.restore({ collectionId })` / `documents.emptyTrash()` |
| **游离 / 预归属草稿发布** | `POST /api/documents.move` + `documents.update` | 先按目标单元 `collectionId` 与 `parentDocumentId` 归属并 `publish: true` | `doc.save({ collectionId, parentDocumentId }, { publish: true })` |
| **全文搜索（`⌘K` 面板）** | `POST /api/documents.search` | `{ query, limit: 20 }`，返回命中文档与 `context` 摘要 | `documents.search({ query, limit: 20 })` |
| **内部链接悬停预览** | `POST /api/unfurls.create`（经原生 `HoverPreviews`） | `{ url, documentId }` | `unfurls.fetchUnfurl(...)` |
| **被引用（反向链接）** | `POST /api/relationships.list` | `{ documentId, type: "backlink" }` | `documents.fetchRelationships(doc.id)` → `doc.backlinks` |
| **历史版本查看与恢复** | `POST /api/revisions.list` / `revisions.info` / `documents.restore` | `{ documentId }` / `{ id: revisionId }` | `revisions.fetchPage` / `revisions.fetch` / `doc.restore({ revisionId })` |
| **单文档导出 Markdown** | `POST /api/documents.export` | `{ id, includeChildDocuments: false }`（或带 `Accept: text/markdown`） | `doc.download({ contentType: ExportContentType.Markdown })` |
| **全库导出 Markdown** | `POST /api/collections.export_all` | `{ format: "outline-markdown", includeAttachments: true, includePrivate: true }` | `collections.exportAll(...)` + `ui.showExportToast` |
| **个人设置（显示名 / 深色模式 / 默认全宽）** | `POST /api/users.update` | `{ name?, preferences?: { fullWidthDocuments?: boolean } }` | `auth.user.save(...)` / `auth.user.savePreference(UserPreference.FullWidthDocuments, val)` / `ui.setTheme(...)` |
