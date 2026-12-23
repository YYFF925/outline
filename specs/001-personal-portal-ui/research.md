# Phase 0 Research: 个人知识门户与三栏阅读界面

**Feature Branch**: `custom` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

本文件汇总 Phase 0 技术调研结论，以 **Decision（决策）/ Rationale（依据）/ Alternatives considered（备选方案）** 结构记录每项关键技术决策，所有源码路径与行号均基于当前 `custom` 分支核验。

---

## 1. `Document.summary` 摘要字段的增量开放（FR-007、Clarification 2026-11-25、Constitution Principle II）

### 事实核查
- 数据库表 `documents` 已存在可空列 `summary text`（[server/migrations/baseline/schema.sql](../../../server/migrations/baseline/schema.sql#L356)），ORM 模型（[server/models/Document.ts](../../../server/models/Document.ts#L348-L354)）已声明 `@Length({ max: DocumentValidation.maxSummaryLength })`（上限 `1000` 个 Unicode 码位，见 [shared/validations.ts](../../../shared/validations.ts#L81)）及 `@SkipChangeset`。
- 后端任何 Sequelize lifecycle hooks（生命周期钩子，如 `@BeforeSave`、`@BeforeUpdate`）均不覆盖 `summary`；`Document.getSummary()` 仅作为只读回退方法存在。
- Presenter（数据展示器，[server/presenters/document.ts](../../../server/presenters/document.ts#L106-L108)）仅在 `document.summary` 为真值时才输出 `res.summary`。前端调用 `doc.save({ summary: null })` 时，客户端基类 `Model.save`（[app/models/base/Model.ts](../../../app/models/base/Model.ts#L216)）会执行 `Object.assign({}, params, model)`，因此即使 `presentDocument` 保持既有条件输出不变，前端 MobX 状态仍会自动保留 `summary: null` 从而正确清空缓存。
- `DocumentsUpdateSchema`（`server/routes/api/documents/schema.ts`）、`documentUpdater`（[server/commands/documentUpdater.ts](../../../server/commands/documentUpdater.ts#L8-L83)）及前端模型 [app/models/Document.ts](../../../app/models/Document.ts) 均尚未接通 `summary` 写入与绑定。

### Decision
1. **严格仅在更新接口增量开放**：仅在 `DocumentsUpdateSchema`（`server/routes/api/documents/schema.ts`）中增量接收可选参数 `summary: z.string().trim().max(DocumentValidation.maxSummaryLength).nullish()`，并在 `server/commands/documentUpdater.ts` 中透传至 `document.fill`（空字符串 `""` 规范化为 `null`，未传 `undefined` 时保持原值）。
2. 将 `server/models/Document.ts` 中 `summary` 属性类型放宽为 `string | null` 并补充 `@AllowNull`。
3. **保持 `documents.create`、`documentCreator.ts`、`documents.ts` 与 `server/presenters/document.ts` 100% 原样不变**，不改变任何既有请求/响应行为；新建分类或知识单元若填写了非空简介/说明，由前端在 `documents.create(...)` 成功后再调用 `doc.save({ summary })` 写入。
4. 在前端 [app/models/Document.ts](../../../app/models/Document.ts) 上增量添加 `@Field @observable summary: string | null = null`。

### Rationale
- 仅改动后端 3 个文件，零数据库迁移、零既有请求/响应结构变化、不触碰 ProseMirror 编辑器内核，严格逐字对齐项目宪法 v1.1.1 Principle II 例外条款与 `Clarification 2026-11-25`（「仅在更新操作中增量开放写入」）。
- 知识单元卡片简介与文档正文彻底解耦，修改正文不会覆盖独立简介。

### Alternatives considered
- **将简介写入文档首段或 Frontmatter（前置元数据）**：违背 FR-007「独立的单元简介（可编辑，非正文内容）」与无缝编辑的纯净性。
- **新建数据库表或外部存储存放简介**：违反宪法 Principle II（禁止变更数据库 Schema）与 Principle III（禁止第二套内容存储）。

---

## 2. 混合/平铺文集的层级分类与虚拟「默认」分类升格（FR-006、原型差异说明）

### 事实核查与原型差异
- **原型差异**：对 [prototype.html](prototype.html) 逐行核验表明，原型中**并未实现**虚拟「默认」分类逻辑（原型在空领域显示 `"这个领域还没有分类"`，在无分类时点击新建知识单元会 Toast 拦截 `"请先新建分类"`）。本规格 `spec.md` FR-006 与 Clarification 2026-11-25 明确要求兼容历史平铺/混合结构文集，因此本项以 `spec.md` 为最高依据，属于规格相对原型的增量机制。
- **API 载荷特性**：`collections.documents` 返回 `NavigationNode[]`（节点树仅含 `{ id, title, url, icon, color, children }`），不包含正文 `data`、`summary` 与 `updatedAt`；而 `documents.list`（Web 客户端携带 `x-api-version >= 3`）返回包含 ProseMirror JSON `data`、`summary`、`updatedAt` 与 `parentDocumentId` 的完整呈现对象。前端 `Document.isEmpty`（[app/models/Document.ts](../../../app/models/Document.ts#L414)）通过 `!!this.data && ProsemirrorDataHelper.isEmpty(this.data)` 判定正文是否为空。

### Decision
1. **领域数据全量加载**：进入领域浏览页（`browse`）或基于文集解析层级时，同时调用 `collection.fetchDocuments()` 获取有序 `NavigationNode[]` 树骨架，并分页拉取 `documents.fetchPage({ collectionId, limit: 100 })` 直到该文集下的文档全部入库到 MobX `DocumentsStore`。
2. **第 1 层节点（Root Docs）确定性分类规则**：
   - 满足 `node.children.length > 0` **或** `doc.isEmpty === true` → 归类为左侧**实体分类（Real Category）**。
   - 满足 `node.children.length === 0` **且** `doc.isEmpty === false` → 判定为**平铺知识单元（Flat Knowledge Unit）**，自动聚合进一个合成的**虚拟「默认」分类**（`id: "__virtual_default__"`，`title: "默认"`，`isVirtual: true`）。
3. **分类说明（Category Description）存储策略**：
   - 新建或编辑分类时，弹窗中的可选「说明」字段写入 `categoryDoc.summary`（而非正文 `data`），保持新建空分类的 `data` 为空。展示分类说明时优先读取 `categoryDoc.summary?.trim()`，若为空且 `!categoryDoc.isEmpty`，再提取正文纯文本作为兼容回退。这避免了“新建空分类若填写了说明会被误判为无子文档且有正文的平铺知识单元”的自相矛盾。
4. **虚拟「默认」分类升格（Promotion）事务流程**：
   - 当用户在虚拟「默认」分类下点击 `+ 新建知识单元` 并提交表单时：
     1. 检查当前文集是否已存在名为「默认」的实体分类；若无，则通过 `documents.create` 创建发布态顶层空正文文档（`title: "默认"`, `collectionId`, 空 `data`）作为实体「默认」分类。
     2. 在该实体「默认」分类下创建新知识单元（`parentDocumentId: defaultCategory.id`）。
     3. 将原虚拟「默认」分类中的其余平铺顶层文档逐一通过 `documents.move({ id, parentDocumentId: defaultCategory.id, collectionId })` 移入该实体「默认」分类（Outline 的文档 URL `/doc/<slug>-<urlId>` 与 `parentDocumentId` 无关，移动不会破坏任何内部链接或反向链接），从而避免页面上出现一虚一实两个「默认」分类。若单篇移动失败，仅提示并保留该文档在文集内，不丢失数据。

### Rationale
- 利用 `summary` 承接分类说明与 `data` 判空相结合，使 FR-005、FR-006 与 Clarion 2026-11-25 在所有边界组合下保持完全自洽。
- 升格后统一收拢平铺文档到实体「默认」分类下，使卡片拖拽排序（同父节点内兄弟排序）与面包屑层级立即可用。

### Alternatives considered
- **将分类说明写入分类文档正文 `data`**：会导致新建空分类一旦填写说明就立刻被识别为平铺知识单元并掉入虚拟「默认」分类。
- **升格时不迁移旧平铺文档**：会导致左侧同时出现实体「默认」与虚拟「默认」两个同名分类。

---

## 3. 纯壳层前端架构与共生边界（`app/portal/`）（Constitution Principle II & V）

### 事实核查
- [app/components/AuthenticatedLayout.tsx](../../../app/components/AuthenticatedLayout.tsx) 统一包裹所有已登录路由，挂载了 `DocumentContextProvider`、`RightSidebarProvider`、`PortalContext`、`DragAndDropProvider`、`<Layout>` 与 `<CommandBar>`。
- 本 fork 此前在 `app/hooks/useCollectionFocusedNav.ts` 尝试过局部侧栏切换，但仍绑定旧版 `Layout`、`Sidebar`、`Header` 与 `Scene`。

### Decision
- 在 `app/portal/` 下构建内聚的门户前端壳层模块（`styles/`、`utils/`、`hooks/`、`components/`、`modals/`、`scenes/`），由 `PortalShell` 承担全局顶栏（Topbar）、副栏（Subbar）、响应式抽屉与主工作区视口框架。
- 在 [app/components/AuthenticatedLayout.tsx](../../../app/components/AuthenticatedLayout.tsx) 与 [app/routes/authenticated.tsx](../../../app/routes/authenticated.tsx) 中做最小接入，替换旧版 `Layout` / `Sidebar` / `Header` / `CommandBar` 的渲染，保留 Outline 原生底层 Context Providers（`WebsocketProvider`、`DocumentContextProvider`、`RightSidebarProvider`、`PortalContext`、`DragAndDropProvider`）以及全局 `Theme`、`Toasts`、`Dialogs`、`ErrorBoundary`。
- 公开路由（`/` 登录、`/logout`、`/s/:shareId` 分享页、`/oauth/authorize`）保持原样不变。

### Rationale
- 将定制代码集中收敛在 `app/portal/` 目录，对上游文件改动面降至最少（仅路由与壳层入口），极大降低未来 `custom` 分支合并上游 `main` 的冲突成本。

### Alternatives considered
- **在旧版 `Sidebar`、`Header`、`Scene`、`Home`、`Collection` 原地打补丁**：冲突面覆盖数十个上游文件，且难以彻底剥离多用户/协作/商业化残留 UI。

---

## 4. 设计令牌、全视口布局与滚动容器策略（FR-013、FR-016、`prototype.html`）

### 事实核查
- `prototype.html` 采用全视口锁定布局（`#app { display: flex; flex-direction: column; height: 100vh; overflow: hidden }`），主体 `#workspace` 内部分为各自独立滚动的左侧边栏、中栏阅读/编辑舞台 `#article` 与右侧大纲栏。
- Outline 原生 `app/scenes/Document/components/Contents.tsx` 使用 `useWindowScrollPosition` 监听 `window` 滚动，在 `#article` 作为独立滚动容器时无法触发 ScrollSpy（滚动高亮）。

### Decision
1. **主题令牌注入**：新增 `PortalThemeStyle`（`styled-components` 的 `createGlobalStyle`），随 `UiStore.resolvedTheme`（`"light"` | `"dark"`）输出与 `prototype.html` 完全一致的 CSS 变量（`--background`、`--content`、`--card`、`--sidebar`、`--border`、`--card-border`、`--foreground`、`--muted-foreground`、`--placeholder`、`--code-foreground`、`--primary`、`--primary-foreground`、`--accent`、`--link`）及低饱和 `color-mix` 交互类（`.soft-hover`、`.soft-active`、`.bar-active`）。所有门户组件使用 Outline 既有的 `styled-components` 编写，不引入 Tailwind 构建依赖。
2. **容器级滚动监听（`#article` Scroll Container）**：
   - 将阅读/编辑区 `#article` 的 `ref` 传入 `PortalTableOfContents` 与 `useSubbarAutoHide`。
   - `PortalTableOfContents` 直接监听 `#article` 的 `scroll` 事件：以距 `#article` 顶部 `90px` 为判定基准线，滚动到底部（距底 `<= 4px`）时强制高亮最后一个标题；点击目录项后调用目标元素 `scrollIntoView({ behavior: "smooth", block: "start" })` 并更新 URL hash。
   - `useSubbarAutoHide`（仅 `unit` 与 `draft` 视图启用）监听 `#article` 的 `scrollTop`：向下滚动超过 `lastSt + 6 && st > 120` 时收起次栏（`max-height: 0; opacity: 0`）；向上滚动 `st < lastSt - 6` 时恢复；切换文档或草稿时立即重置为显示并归零滚动条（同文档内重渲染则保持 `scrollTop`）。

### Rationale
- 原生全视口局部滚动使左栏目录、中栏正文与右栏目录互不干扰，避免传统整页滚动导致的固定头部抖动。
- `styled-components` 是 Outline 原生唯一 CSS-in-JS 栈，零额外构建风险。

### Alternatives considered
- **沿用 `window` 滚动 + `position: sticky` 三栏**：在长目录或超宽屏下易出现侧栏高度截断与嵌套滚动冲突，且与原型 `100vh` 锁定模型不一致。
- **在 Vite 中接入 Tailwind CSS**：增加与 Outline 原生样式体系的冲突及打包体积，违反最小改动原则。

---

## 5. 文档层级路由与原生无缝编辑集成（FR-008–FR-011、FR-014、FR-015）

### 事实核查
- Outline 原生 [app/scenes/Document/components/DataLoader.tsx](../../../app/scenes/Document/components/DataLoader.tsx)、`useDocumentSave.ts`、`Editor.tsx`（含 Y.js `MultiplayerEditor`）、`DocumentTitle.tsx`、`HoverPreviews.tsx`、`shared/editor/nodes/Heading.ts`（内置 `#` 标题锚点复制）、`RevisionViewer.tsx` 与 `DocumentContext.tsx` 已完整提供无缝编辑、选区浮动工具栏、`/` 命令菜单、内部链接悬停预览、历史版本对比与恢复。
- `useDocumentSave.ts` 返回 `isSaving`、`isUploading`、`isPublishing`、`onSave`、`handleChangeTitle` 等完整状态与回调。

### Decision
1. **统一层级路由解析器（`app/portal/utils/hierarchy.ts`）**：
   - 提供纯函数 `resolveDocumentTier(document, collection, docsById)`，严格返回可辨识联合类型：`orphan-draft`（无 `collectionId` 且未发布）、`assigned-draft`（有 `collectionId` 但未发布）、`category`（已发布且满足分类判定的第 1 层文档）、`unit-home`（第 2 层知识单元本身，或虚拟「默认」下的平铺顶层文档）、`unit-doc`（第 3 层及以下内部文档），同时输出 `ancestors`、`unitRoot`、`category` 与同属兄弟单元 `siblings`。
2. **全入口自动按层级路由（FR-014）**：
   - 在 `/doc/:documentSlug` 挂载 `PortalDocumentScene`（复用 `DataLoader` 加载文档、策略、Collection 树与 Revision）。当解析结果为 `category` 时，立即通过 `history.replace(collectionCategoryPath(collection, document.id))` 重定向至领域浏览页并高亮选中该分类。这确保搜索结果、编辑器内内部链接、反向链接与外链均自动落入正确层级视图，无需修改 ProseMirror 内部链接点击逻辑。门户自身 UI 的卡片/面包屑点击则直接调用 `navigateToDocument` 跳至目标路径，避免多余跳转。
3. **三栏 / 单栏舞台内复用原生编辑器**：
   - 复用 `DataLoader`、`useDocumentSave`、`DocumentEditor`、`DocumentTitle`（隐藏图标选择与显示，彻底零图标）、`DocumentContext` 与 `RevisionViewer`。
   - 原地无缝编辑：除归档、回收站、历史版本预览及无写入权限外，始终以 `readOnly={false}` 渲染编辑器，不展示任何「编辑 / 完成」切换按钮。
   - 保存状态映射：订阅 `useDocumentSave` 的 `isSaving` / `isUploading`，在 Subbar 右侧展示 `"保存中…"`，保存完成后切换为 `"已保存"` 并在 `1800ms` 后淡出。
   - 正文底部三件套（仅非草稿且非历史版本预览时按需渲染）：`SubDocumentsGrid`（2 列卡片，仅标题与相对时间，无图标）、`BacklinksList`（挂载时触发 `documents.fetchRelationships(doc.id)`，展示引用文档标题与完整归属路径）、`PrevNextNav`（基于 `flattenUnitDFS(unitRoot)` 计算 `[unitHome, ...dfs(children)]` 序列）。
   - 全宽切换支持：读写 `document.fullWidth` 并同步触发 `document.save({ fullWidth })`，受个人设置 `UserPreference.FullWidthDocuments` 默认值影响。

### Rationale
- 100% 复用 Outline 原生 ProseMirror + Y.js 协作与撤销/选区/斜杠菜单基础设施，零风险满足宪法 Principle II。

### Alternatives considered
- **自建轻量编辑器或独立 Markdown 渲染器**：违反 Principle II，且无法保证与现有 ProseMirror JSON 数据及实时自动保存的 100% 兼容。

---

## 6. 同级拖拽排序与 `documentMover` 索引偏移语义（FR-005、FR-007、FR-008）

### 事实核查
- 仓库 `package.json` 已内置 `@dnd-kit/core`（`^6.3.1`）、`@dnd-kit/sortable`（`^10.0.0`）与 `@dnd-kit/modifiers`（`^9.0.0`）。
- 后端 [server/commands/documentMover.ts](../../../server/commands/documentMover.ts#L81-L87) 在同父节点且同文集内重排顺序时，若 `fromIndex < index`，会自动执行 `toIndex = index - 1` 以补偿移除原位置元素带来的数组下标前移。
- [server/models/Collection.ts](../../../server/models/Collection.ts) 中 `collection.sort` 默认为 `{ field: "title" | "index", direction: "asc" | "desc" }`；当 `sort.field !== "index"` 时，前端 `collection.sortedDocuments` 会按标题字母排序而非结构索引顺序。

### Decision
- 使用 `@dnd-kit/core` + `@dnd-kit/sortable` 为领域页左侧分类列表、右侧知识单元卡片网格、以及三栏页左侧文档树实现**严格同级内**拖拽排序（不同父节点之间禁止落放，与原型一致）。
- 封装索引换算纯函数 `computeReorderApiIndex(fromIndex, toIndex)`：当 `fromIndex < toIndex` 时传 `toIndex + 1`，否则传 `toIndex`，以精确抵消 `documentMover.ts:81-87` 的 `index - 1` 补偿逻辑。
- 仅在领域页拖拽分类或单元卡片且 `collection.sort.field !== "index"` 时，先调用 `collection.save({ sort: { field: "index", direction: "asc" } })` 切换为索引排序。单元内部始终取原始分类节点下保存的单元子树，按各层 `children` 的数组顺序阅读。同级拖动只移动文档，无需修改文集设置。这样首页和章节页都能展示完整目录，避免按已加载文档的创建时间反向拼出章节。

### Rationale
- 复用仓库已安装的成熟库（符合用户规范与依赖策略），无障碍性与指针事件表现稳定；精确对齐后端 `documentMover` 偏移行为避免“向后拖拽总是差一位”的常见 Bug。

### Alternatives considered
- **使用原生 HTML5 `draggable`**：跨浏览器幽灵图与触摸/指针体验较差，且无法复用现有 `@dnd-kit` 依赖。

---

## 7. 搜索命令面板、个人实用视图、导出与设置（FR-002、FR-012、FR-013、FR-015）

### 事实核查
- 后端已完整支持：`documents.search`（带全文片段高亮上下文）、`documents.viewed`、`documents.drafts`、`documents.archived`、`documents.deleted`、`documents.duplicate`（`recursive: true`）、`documents.archive`、`documents.delete`（支持 `permanent: true`）、`documents.restore`、`documents.empty_trash`、`documents.export`、`stars.create`/`delete`/`list`、`collections.create`/`update`/`delete`/`export_all`、`users.update`（`UserPreference.FullWidthDocuments` 已存在于 `shared/types/user.ts`）。
- 全局提示框架已内置 `sonner`（`app/components/Toasts.tsx`）。

### Decision
1. **全局命令搜索面板（`PortalCommandPalette`）**：以 `⌘K` / `Ctrl+K` 唤醒（替代旧版 `CommandBar` UI）。输入为空时展示「最近浏览」（`documents.recentlyViewed` 前 5 项）+ 上下文感知命令（当前单元新建文档、收起/展开侧栏、新建知识单元、新建草稿、回首页、草稿箱、归档、回收站、设置、新建领域、深浅主题切换、快捷键 `?`）；输入关键词时防抖调用 `documents.search` 并用 `<mark>` 高亮命中片段与完整归属路径，支持 `↑`/`↓`/`Enter`/`Esc`。
2. **个人实用视图与计数同步**：在 `PortalShell` 初始化时静默预拉取草稿、归档、回收站首屏数据（或监听对应 Store 集合变化），实时驱动头像菜单的 `草稿箱`、`归档`、`回收站` 计数徽章。
   - `PortalDrafts` / `PortalArchive` / `PortalTrash` / `PortalSettings` 共享居中的 `max-w-4xl` 单栏壳层，移除所有 SaaS/团队设置页入口（仅保留显示名称、深色模式、只读“阅读即编辑”状态提示、默认全宽阅读 `UserPreference.FullWidthDocuments`、导出全库 Markdown `collections.export_all`）。
3. **游离草稿与发布**：无 `collectionId` 的草稿进入单栏编辑舞台（无左栏树，保留右侧 TOC 与自动保存），Subbar 显示 `首页 / 草稿箱 / 未归类草稿` 与 `归类并发布` 按钮；若草稿已有 `collectionId` 与目标单元，则直接一键发布。
4. **安全删除与子文档级联**：
   - 领域（Collection）非空时仍拦截删除。分类使用文档删除接口，确认后将整个分类及下级内容移入回收站，避免用户逐项迁移。删除领域时还需处理后端 `checkLastCollection`（最后一个非个人文集不可删）异常并以友好 Toast 提示。
   - 知识单元/文档执行 `创建副本` 固定传 `{ recursive: true }` 并打开新副本；执行 `归档`/`删除` 后，若当前视图正处于被移除子树内，自动退回上级（单元被移除退回当前分类 `browse` 页，子文档被移除退回父文档）。
   - 恢复文档时按「原 `parentDocumentId` → 原 `collectionId` → 首个可用活跃文集」降级定位（对应 `documents.restore` 的 `collectionId` 参数）。

### Rationale
- 全部状态流转直接依托 Outline 既有 Store 与 API，实现真实持久化与即时响应，零商业化与协同噪音。

### Alternatives considered
- **复用旧版 `CommandBar`（`kbar`）与 `app/scenes/Settings/` 路由树**：旧版 `CommandBar` 的分组样式及 `Settings` 左侧栏包含大量团队/计费/API/分享设置项，与原型和个人纯用定位冲突。
