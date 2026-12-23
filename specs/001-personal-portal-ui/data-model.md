# Phase 1 Data Model: 个人知识门户与三栏阅读界面

**Feature Branch**: `custom` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md) | **Research**: [research.md](research.md)

本文件定义个人知识门户如何无损映射 Outline 既有持久化实体（`Collection`、`Document`、`Revision`、`Star`、`User`），以及前端层级解析、虚拟「默认」分类升格与 UI 状态模型。

---

## 1. 四层知识架构与实体映射（Four-Tier Entity Mapping）

| 门户概念 | Outline 持久化实体与层级条件 | 关键字段与来源 | 图标渲染规则 | 说明 |
|---|---|---|---|---|
| **领域（Domain）** | `Collection`（未归档且未删除） | `id`, `name`, `index`, `description`, `sort`, `documents: NavigationNode[]` | 纯文字 | 对应顶栏领域标签与首页领域卡片；支持 `collections.move` 排序或按 `index` 排序。 |
| **分类（Category）** | `Collection` 下第 1 层已发布 `Document`（满足 `children.length > 0 \|\| doc.isEmpty`），或合成的虚拟「默认」分类 | `id`, `title`, `description`（优先 `doc.summary`，兼容回退 `!doc.isEmpty` 正文纯文本）, `units: PortalUnit[]`, `isVirtual: boolean` | **零图标**（纯文字名称 + 右侧单元数/悬停 `···`） | 新建/编辑分类弹窗将「说明」写入 `doc.summary`，保持新空分类的 `data` 为空。 |
| **知识单元（Knowledge Unit / 文档站）** | 第 2 层已发布 `Document`（父节点为实体分类），或位于虚拟「默认」分类下的第 1 层平铺非空 `Document` | `id`, `title`, `summary: string \| null`（独立单元简介，上限 1000 字）, `data`（单元首页正文）, `updatedAt`, `fullWidth`, `isStarred`, `children: NavigationNode[]` | **零图标**（即使 DB 存在 `doc.icon` 也一律隐藏） | 卡片仅展示纯文字标题、独立 `summary`、`更新于 ...` 与悬停 `···`；正文即单元首页。 |
| **内部文档（Internal Document）** | 第 3 层及以下已发布 `Document`（祖先链包含所属知识单元） | `id`, `title`, `data`, `updatedAt`, `parentDocumentId`, `fullWidth`, `isStarred`, `backlinks` | **零图标**（树条目、下级卡片、反链均纯文字） | 左栏仅展示当前单元内部树，第 1 级相对单元标题右移缩进，折叠箭头位于最右侧。 |
| **草稿（Draft）** | `Document`（`publishedAt === null` 且未归档/未删除） | **游离草稿**：`collectionId == null`<br>**预归属草稿**：`collectionId != null`（可选 `parentDocumentId` 指向目标单元） | **零图标** | 游离草稿进入单栏编辑并提供「归类并发布」；已归属单元的草稿提供一键「发布到单元」。 |

---

## 2. 层级解析与分类状态机（Classification & State Transitions）

### 2.1 领域根节点分类算法 `classifyCollectionRoots(nodes, docsById)`

输入：文集有序根节点 `nodes: NavigationNode[]`（来自 `collection.sortedDocuments`）与已加载的文档映射 `docsById: Map<string, Document>`。

1. 遍历 `nodes` 中每个顶层 `node`：
   - 取 `doc = docsById.get(node.id)`。
   - **判定为实体分类（Real Category）**的条件：
     `node.children.length > 0` **或** `doc === undefined`（加载中保守占位） **或** `doc.isEmpty === true`。
   - **判定为平铺知识单元（Flat Knowledge Unit）**的条件：
     `node.children.length === 0` **且** `doc !== undefined` **且** `doc.isEmpty === false`。
2. 若存在至少 1 个平铺知识单元，生成一个合成虚拟分类置于实体分类之后（或唯一分类时自动选中）：
   ```ts
   interface PortalCategory {
     id: string; // 实体分类为 doc.id；虚拟分类固定为 "__virtual_default__"
     title: string; // 虚拟分类固定为 "默认"
     description: string; // doc.summary?.trim() || (!doc.isEmpty ? extractPlainText(doc.data) : "")
     isVirtual: boolean;
     document?: Document;
     units: PortalUnitNode[]; // 每个元素含 node: NavigationNode, document?: Document
   }
   ```
3. 默认选中分类优先级：URL 查询参数 `?category=<id>` 匹配项 → 当前记住的该领域分类 ID → 首个分类（实体分类优先；若无实体分类且存在虚拟「默认」分类，则选中虚拟「默认」）。

### 2.2 虚拟「默认」分类升格状态机（Virtual → Real Promotion）

```text
[状态 A: 虚拟「默认」分类]
  - 左侧列表显示「默认」(isVirtual=true)，右侧网格展示平铺顶层文档卡片 (parentDocumentId = null)
  - 触发事件: 用户点击 `+ 新建知识单元` 并提交表单 (title, summary)
        │
        ▼
[执行升格事务]
  1. 若当前领域尚无名为 "默认" 的实体分类，调用 documents.create({ title: "默认", collectionId, data: emptyProsemirrorData }, { publish: true })
     → 得到实体分类 defaultCat (第1层, isEmpty=true)
  2. 创建新知识单元: documents.create({ title, summary, collectionId, parentDocumentId: defaultCat.id, data: emptyProsemirrorData }, { publish: true })
  3. 遍历原虚拟分类下的其余平铺顶层文档 u：
     调用 documents.move({ id: u.id, collectionId, parentDocumentId: defaultCat.id })
        │
        ▼
[状态 B: 实体「默认」分类]
  - 虚拟分类消失，左侧显示实体「默认」分类（支持重命名/说明编辑/卡片拖拽排序）
  - 导航进入新建的知识单元首页并聚焦正文
```

### 2.3 文档层级判定 `resolveDocumentTier(document, collection, docsById)`

给定当前打开的 `document: Document`，按以下确定性优先级返回路由与上下文解析结果：

```ts
type ResolvedDocumentContext =
  | { kind: "orphan-draft"; document: Document }
  | {
      kind: "assigned-draft";
      document: Document;
      collection: Collection;
      unitRoot?: NavigationNode;
      category?: PortalCategory;
    }
  | {
      kind: "category";
      document: Document;
      collection: Collection;
    }
  | {
      kind: "unit-home" | "unit-doc";
      document: Document;
      collection: Collection;
      category: PortalCategory; // 实体分类或虚拟「默认」分类
      unitRoot: NavigationNode; // 单元首页 NavigationNode
      ancestors: NavigationNode[]; // unitRoot 之后、document 之前的内部祖先路径
      siblings: NavigationNode[]; // 同分类下其余知识单元（用于“同属「分类名」”）
      isFlatUnit: boolean; // true 表示来自虚拟「默认」分类（depth-1 平铺单元）
    };
```

判定顺序：
1. 若 `document.isDraft`：
   - 无 `document.collectionId` → `orphan-draft`。
   - 有 `document.collectionId` → `assigned-draft`（若 `document.parentDocumentId` 指向某单元或单元子孙，解析对应 `unitRoot` 与 `category`）。
2. 若已发布（`!document.isDraft`）且位于 `collection` 树中：
   - 追溯路径 `path = collection.pathToDocument(document.id)`（从第 1 层根节点到当前节点）。
   - `path.length === 1`（顶层文档）：
     - 若 `rootNode.children.length === 0 && !document.isEmpty` → 属于虚拟「默认」分类下的平铺知识单元，返回 `kind: "unit-home"`（`isFlatUnit: true`, `category: virtualDefault`）。
     - 否则 → 返回 `kind: "category"`（触发重定向至所属领域浏览页并选中该分类）。
   - `path.length === 2` → 返回 `kind: "unit-home"`（`category` 为 `path[0]` 对应的实体分类，`unitRoot` 为 `path[1]`，`ancestors: []`）。
   - `path.length >= 3` → 返回 `kind: "unit-doc"`（`category` 为 `path[0]`，`unitRoot` 为 `path[1]`，`ancestors` 为 `path.slice(2, -1)`）。
3. 归档/回收站文档（`isArchived || isDeleted`）若未在活跃树中：仍允许只读预览（沿用单栏/三栏只读舞台并保留恢复/永久删除操作），退出或恢复后按策略回到活跃树。

### 2.4 删除/归档退出与恢复回退规则

- **当前文档/单元被移除时（Delete / Archive）**：
  - 删除或归档**知识单元**（含自身或祖先为当前浏览单元）：自动跳转至所属 `Collection` 的 `browse` 视图并保持当前分类选中。
  - 删除或归档**内部子文档**：自动跳转至其直接父文档 `parentDocumentId`（或单元首页）。
- **从归档/回收站恢复时（Restore）**：
  - 优先尝试恢复回原 `collectionId`（`documents.restore({ id, collectionId })`）；若原父文档存在且未删除则自动回挂；
  - 若原文集已不存在或不可恢复，则回退至 `collections.allActive[0]`（首个可用活跃领域）；若没有任何可用领域，提示 Toast `"未找到可恢复的位置"`。

---

## 3. 前端门户 UI 状态模型（Portal UI State Model）

门户状态分为**复用全局 `UiStore` 持久化状态**与**局部壳层/视图状态**：

| 状态名 | 所属层 | 类型与默认值 | 持久化 / 生命周期 |
|---|---|---|---|
| `theme` / `resolvedTheme` | `UiStore` | `"light" \| "dark" \| "system"` | 沿用 `UiStore` 本地存储与 `Theme` Provider |
| `sidebarCollapsed` | `UiStore` | `boolean`（默认 `false`） | 沿用 `UiStore`；桌面端 `Ctrl+.` / Subbar 按钮切换 |
| `sidebarWidth` | `UiStore` | `number`（默认 `264`，范围 `200..440`） | 沿用 `UiStore`；仅三栏页左栏右边缘拖拽更新 |
| `tocVisible` | `UiStore` | `boolean`（默认 `true`） | 沿用 `UiStore`；宽屏 `>= 1024px` 生效 |
| `mobileSidebarVisible` | `UiStore` | `boolean`（默认 `false`） | 内存态；`< 768px` 抽屉开关，路由/选择/遮罩/`Esc` 或窗口升至 `>= 768px` 时归 `false` |
| `subbarHidden` | `PortalShell` 上下文 | `boolean`（默认 `false`） | 内存态；仅 `unit` / `draft` 视图随 `#article` 滚动自动切换，切文档时重置为 `false` |
| `saveStatus` | `PortalDocumentScene` | `"idle" \| "saving" \| "saved"` | 内存态；映射 `useDocumentSave.isSaving`，保存完毕 `1800ms` 后回退 `"idle"` |
| `expandedDocIds` | `PortalUnitSidebar` | `Set<string>` | 内存态；打开文档时自动展开 `ancestors` 与 `unitRoot` |
| `selectedCategoryMap` | `PortalShell` 上下文 | `Map<string, string>` | 内存态 + URL `?category=<id>` 同步，刷新或直达链接可还原 |
| `paletteState` | `PortalCommandPalette` | `{ open: boolean; mode: "search" \| "link" }` | 内存态；`⌘K` / `Ctrl+K` 唤醒，`Esc` 或点击遮罩关闭 |
| `historyIds` | `DocumentsStore.recentlyViewed` | `Document[]` | 由 `MarkAsViewed` 服务端持久记录驱动，首页「继续阅读」与搜索空态直接消费 |

---

## 4. 数据校验规则与约束（Validation & Invariants）

1. **`Document.summary`**：
   - 服务端与客户端均截断/去除首尾空白（`.trim()`），长度上限 `DocumentValidation.maxSummaryLength`（`1000` 个 Unicode 码位）。
   - 允许为 `null` 或空字符串（提交空字符串标准化为 `null`）。
2. **门户表单必填校验**：
   - 领域名称（`Collection.name`）、分类名称（`Document.title`）、知识单元名称（`Document.title`）必填（去空后长度 >= 1）；空提交时聚焦对应输入框并触发 Toast `"请填写{字段名}"`。
3. **领域和文档的删除规则**：
   - 领域下仍有分类或文档时禁止删除，Toast 提示 `"领域下还有分类，请先移走或删除"`。
   - 实体分类是领域根部的文档。用户确认后，前端仅对分类 ID 调用一次 `documents.delete`，省略 `permanent`，由服务端在同一事务中将分类及其下属知识单元和各级子文档移入回收站。无需逐项移动或删除。删除请求失败时显示错误提示，不主动移除列表项。虚拟「默认」分类没有对应的分类文档，不提供删除入口。
   - 删除包含子文档的知识单元/文档时，确认弹窗明确告知「其下级文档会一并移入回收站，30 天内可恢复。」。
4. **全站零图标不变量（Zero-Icon Invariant）**：
   - 领域不显示或编辑 `Collection.icon`。任何门户 UI 组件均不得读取、渲染或提供编辑 `Document.icon` / `Document.color` 的入口；数据库历史存留的 `document.icon` 值保持原样不被破坏，但在界面的分类、卡片、目录树、面包屑、搜索结果、首页列表中一律不可见。
