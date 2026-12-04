---

description: "Task list for 个人知识门户与三栏阅读界面 (001-personal-portal-ui)"
---

# Tasks: 个人知识门户与三栏阅读界面

**Input**: Design documents from `/specs/001-personal-portal-ui/`
**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: 依据 `spec.md` 与 `plan.md` / `quickstart.md`，本清单包含针对 `Document.summary` API 契约（`documents.test.ts`）与前端层级判定/升格/拖拽换算纯函数（`hierarchy.test.ts`）的定向单元测试任务。

**Organization**: 任务按 Phase 1（初始化）、Phase 2（基础阻塞前置）及 User Story（按优先级 `US1`–`US4`）分组，支持按故事独立实现与验收。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 可并行执行（操作不同文件、无同阶段未完成前置依赖）
- **[Story]**: 所属用户故事（仅 User Story 阶段标注：`[US1]`, `[US2]`, `[US3]`, `[US4]`）
- 所有描述均包含精确的仓库相对文件路径与关键数据约束

## Path Conventions

- **Frontend Portal Shell**: `app/portal/`（`styles/`, `utils/`, `hooks/`, `components/`, `modals/`, `scenes/`）
- **Existing Frontend Touchpoints**: `app/components/`, `app/routes/`, `app/models/`
- **Existing Backend Touchpoints**: `server/models/`, `server/routes/api/documents/`, `server/commands/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: 初始化 `app/portal/` 目录结构与门户全局设计令牌（Design Tokens）样式表

- [X] T001 创建门户模块目录结构 `app/portal/{styles,utils,hooks,components,modals,scenes}/`（遵循 `plan.md`）
- [X] T002 [P] 在 `app/portal/styles/PortalThemeStyle.ts` 实现 `PortalThemeStyle`，随 `UiStore.resolvedTheme` 注入 Light/Dark CSS 变量（`--background`: `#ffffff`/`#0f1115`、`--content`: `#ffffff`/`#111318`、`--card`: `#f8fafc`/`#171a21`、`--sidebar`: `#f6f7f9`/`#13161b`、`--border`: `#e5e7eb`/`#262b35`、`--card-border`: `#eef0f3`/`#1e232c`、`--foreground`: `#111827`/`#e5e7eb`、`--muted-foreground`: `#6b7280`/`#9ca3af`、`--placeholder`: `#9ca3af`/`#6b7280`、`--code-foreground`: `#1f2937`/`#d1d5db`、`--primary`: `#2563eb`/`#3b82f6`、`--primary-foreground`: `#ffffff`、`--accent`: `#f1f3f6`/`#20242d`、`--link`: `#2563eb`/`#60a5fa`）、`.soft-hover`（5%）、`.soft-active`（8%）、`.bar-active`（左侧 `2px` `--primary` 指示条）、`.doc-prose` 排版梯度与 `#portal-app { height: 100vh; overflow: hidden }`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: 打通 `Document.summary` 更新写入链路、四层层级与升格纯函数引擎、滚动/快捷键 Hooks 与通用确认弹窗

**⚠️ CRITICAL**: 所有 User Story 阶段均依赖本阶段完成

- [X] T003 [P] 在 `server/models/Document.ts` 为 `summary` 属性补充 `@AllowNull` 并将类型放宽为 `summary: string | null`（保留 `@Length({ max: DocumentValidation.maxSummaryLength })` 即 `1000` Unicode 码位上限，不改动 `server/presenters/document.ts` 既有响应输出逻辑）
- [X] T004 [P] 在 `server/routes/api/documents/schema.ts` 仅于 `DocumentsUpdateSchema` 中增加可选字段 `summary: z.string().trim().max(DocumentValidation.maxSummaryLength).nullish()`（不改动 `DocumentsCreateSchema`）
- [X] T005 在 `server/commands/documentUpdater.ts` 的 `Props` 与 `documentUpdater` 中透传并持久化 `summary`（将空字符串 `""` 规范化为 `null`，未传 `undefined` 时保持原值不被覆盖，不改动 `documentCreator.ts`；依赖 T003、T004）
- [X] T006 [P] 在 `app/models/Document.ts` 新增 `@Field @observable summary: string | null = null` 字段绑定
- [X] T007 在 `server/routes/api/documents/documents.test.ts` 补充 Vitest API 用例，验证 `documents.update` 对 `summary` 的写入、首尾空白裁剪、`1000` 码位校验、省略时保留原值、传 `""`/`null` 清空为 `null` 且保持 `presentDocument` 空值省略行为不变（依赖 T005）
- [X] T008 [P] 在 `app/portal/utils/hierarchy.ts` 实现四层层级解析纯函数：`classifyCollectionRoots`（将 `children.length > 0 || isEmpty` 归为实体分类，将 `children.length === 0 && !isEmpty` 收拢至合成虚拟分类 `id: "__virtual_default__"` / `title: "默认"`）、`resolveDocumentTier`（返回 `orphan-draft | assigned-draft | category | unit-home | unit-doc` 联合上下文）、`getCategoryDescription`（优先 `doc.summary?.trim()`，兼容回退 `!doc.isEmpty` 正文纯文本）及 `navigateToDocument`（FR-014 统一按层级跳转辅助）
- [X] T009 [P] 在 `app/portal/utils/reorder.ts` 实现同级拖拽索引换算 `computeReorderApiIndex(fromIndex, toIndex)`（当 `fromIndex < toIndex` 返回 `toIndex + 1`，否则返回 `toIndex`，抵消 `server/commands/documentMover.ts:81-87` 的减 1 补偿）、`ensureCollectionIndexSort`（首次拖拽时将 `collection.sort` 切为 `{ field: "index", direction: "asc" }`）以及虚拟「默认」升格编排 `promoteVirtualDefaultCategory`（创建或复用实体「默认」空文档分类、在其下新建单元并在带非空简介时补调 `doc.save({ summary })`、逐一将剩余平铺顶层文档通过 `documents.move` 迁入其下）
- [X] T010 [P] 在 `app/portal/utils/tree.ts` 实现单元前序深度优先扁平化 `flattenUnitDFS`（单元首页自身置于下标 `0` 供上下篇翻页）、祖先展开链提取与 ProseMirror 纯文本摘要提取
- [X] T011 在 `app/portal/utils/hierarchy.test.ts` 编写 Vitest 单元测试，覆盖 `classifyCollectionRoots`、`resolveDocumentTier`、`computeReorderApiIndex`、`promoteVirtualDefaultCategory` 与 `flattenUnitDFS`（依赖 T008、T009、T010）
- [X] T012 [P] 在 `app/portal/hooks/useSubbarAutoHide.ts` 实现监听 `#article` 滚动的副栏自动显隐 Hook（`scrollTop > lastSt + 6 && scrollTop > 120` 隐藏，`scrollTop < lastSt - 6` 恢复，切换文档重置），并在 `app/portal/hooks/usePortalShortcuts.ts` 实现全局快捷键 Hook（`⌘K`/`Ctrl+K`、`Ctrl+.`/`⌘+.`、非输入态 `?`、`Esc` 按 `Popover → Drawer → Modal → Palette` 优先级关闭）
- [X] T013 [P] 在 `app/portal/modals/ConfirmDeleteModal.tsx` 实现删除确认弹窗（红色危险提交按钮，含子文档时提示 `"其下级文档会一并移入回收站，30 天内可恢复。"`）及在 `app/portal/modals/ShortcutsModal.tsx` 实现 7 项键盘快捷键说明弹窗

**Checkpoint**: 后端 `summary` 更新链路与前端层级/重排/Hook 底座就绪，各用户故事可开始独立推进

---

## Phase 3: User Story 1 - 门户首页与全局导航 (Priority: P1) 🎯 MVP

**Goal**: 构建顶部导航壳（Topbar + Subbar + 移动抽屉）、`⌘K` 搜索命令面板、首页门户（继续阅读/收藏/领域/最近更新）、个人实用视图（草稿箱/归档/回收站/设置）以及游离草稿单栏编辑与「归类并发布」，并接入已登录主路由（含旧路由兜底）

**Independent Test**: 登录后在 `/home`、`/drafts`、`/archive`、`/trash`、`/settings` 与游离草稿 `/doc/:documentSlug` 间切换，验证左上角 `Fei Wiki` 回首页、顶栏领域横向栏右键编辑/删除与 `+` 新建、头像菜单实时计数、超链接面包屑跳转、`⌘K` 检索高亮、`?` 快捷键弹窗以及新建草稿单栏编辑并「归类并发布」全部独立可用

### Implementation for User Story 1

- [X] T014 [P] [US1] 在 `app/portal/components/PortalContextMenus.tsx` 实现基于 Radix Popover/ContextMenu（`z-index: 70`）的通用上下文菜单组件，承载顶栏领域右键菜单（`编辑领域`/`删除领域`）、头像下拉菜单（实时计数 `草稿箱`/`归档`/`回收站`、`深色模式` ✓、`键盘快捷键 ?`、`设置`）及共享 `···` 菜单渲染器
- [X] T015 [P] [US1] 在 `app/portal/modals/DomainFormModal.tsx` 实现新建/编辑领域弹窗（Emoji 图标输入默认 `"📁"`、必填去空校验 `name` 空提交聚焦并 Toast `"请填写名称"`、可选 3 行 `description`、支持 `⌘Enter`/`Ctrl+Enter` 提交）
- [X] T016 [P] [US1] 在 `app/portal/modals/PublishDraftModal.tsx` 实现「归类并发布」弹窗（目标知识单元 `<select>` 列出全库 `领域 / 分类 / 单元`，无可用单元时拦截并 Toast `"暂无可发布的目标知识单元"`，提交调用 `doc.save({ collectionId, parentDocumentId }, { publish: true })`）
- [X] T017 [US1] 在 `app/portal/components/PortalTopbar.tsx` 实现 `48px` 全局顶栏（`Fei Wiki` 回 `/home`、横向可滚动 `.chip-scroll` 领域芯片展示 Emoji 图标与 `.soft-active` 选中态、右键管理含非空拦截 `"领域下还有分类，请先移走或删除"` 及后端 `checkLastCollection` 异常 Toast 提示、末尾 `22×22px` `+` 按钮、响应式搜索触发器 `<640px` 仅图标/`176px`/`224px` 含 `⌘K`、`32×32px` 头像按钮；依赖 T014、T015）
- [X] T018 [US1] 在 `app/portal/components/PortalSubbar.tsx` 实现 `44px` 上下文副栏（`home` 视图隐藏、左侧抽屉/折叠按钮与可点击 `--link` 悬停下划线超链接面包屑 `首页 / 领域 / 分类 / 知识单元 / 上级文档`、右侧上下文操作插槽、`.subbar-hidden` 平滑收起动画）
- [X] T019 [US1] 在 `app/portal/components/PortalCommandPalette.tsx` 实现 `⌘K` / `Ctrl+K` 全局搜索与命令面板（`z-index: 50`，空输入展示最近浏览前 5 条与上下文感知命令，支持传入初始查询词，有输入时防抖调用 `documents.search({ query, limit: 20 })` 并高亮 `<mark>` 命中片段与完整路径，支持 `↑`/`↓`/`Enter`/`Esc`，无结果提示 `"没有找到与「{q}」相关的内容"`，零文档图标）
- [X] T020 [US1] 在 `app/portal/PortalShell.tsx` 实现 `#portal-app` 全视口容器与门户 UI 上下文（管理副栏插槽与自动显隐、`?category` 选择记忆、`<768px` 覆盖式抽屉在选定/点击遮罩/`Esc`/视口放大至 `>=768px` 时自动关闭、静默预拉取草稿/归档/回收站数量驱动头像菜单实时计数、挂载 `PortalThemeStyle` / `PortalTopbar` / `PortalSubbar` / `PortalCommandPalette` / `usePortalShortcuts`；依赖 T002、T012、T013、T017、T018、T019）
- [X] T021 [P] [US1] 在 `app/portal/scenes/PortalHomeScene.tsx` 实现门户首页（`max-w-6xl` 单栏滚动，按有数据板块顺序渲染 `继续阅读` 最多 4 张卡片、`收藏` 1/2/3 列列表带 `#f5b301` 星标、`知识领域` 1/2/4 列卡片网格含图标/简介/单元数、`最近更新` 最多 8 项含完整路径与相对时间，空板块自动隐藏，零文档图标）
- [X] T022 [US1] 在 `app/portal/scenes/PortalUtilityScenes.tsx` 实现 `max-w-4xl` 居中单栏个人实用视图：`PortalDraftsScene`（副栏 `+ 新建草稿`、每行按归属显示 `归类发布` 或 `发布`、空态 `"暂无草稿"`）、`PortalArchiveScene`（`知识单元`/`文档` 类型徽标、降级回退恢复、删除、空态 `"归档列表为空"`）与 `PortalTrashScene`（保留 30 天提示、副栏红色 `清空回收站` 确认、恢复与彻底删除、空态 `"回收站为空"`；依赖 T013、T016）
- [X] T023 [P] [US1] 在 `app/portal/scenes/PortalSettingsScene.tsx` 实现 `max-w-4xl` 居中个人设置页（仅保留 3 组卡片：显示名称 `users.update` + 深色模式 `ui.setTheme`、只读“阅读即编辑已开启”提示 + 默认全宽阅读 `UserPreference.FullWidthDocuments`、全库导出 Markdown `collections.export_all` + `ui.showExportToast`）
- [X] T024 [US1] 在 `app/portal/scenes/PortalDocumentScene.tsx` 实现基础文档舞台与游离/预归属草稿单栏编辑（复用原生 `DataLoader`、`useDocumentSave`、`DocumentEditor` 及隐藏图标后的 `DocumentTitle`，强制原地无缝编辑无编辑/完成按钮；去除社交/协同元信息仅保留标题、`更新于 ...` 与 `草稿` 徽标；副栏展示 `首页 / 草稿箱 / [未归类草稿 | 领域 / 单元]`、自动保存态 `"保存中…"` → `"已保存"`、`归类并发布`/`发布到单元` 主按钮与草稿 `···` 菜单；依赖 T012、T013、T016、T020）
- [X] T025 [US1] 将 `PortalShell` 接入 `app/components/AuthenticatedLayout.tsx`（替换旧版 `Layout`/`Sidebar`/`CollectionFocusedSidebar`/`CommandBar`，完整保留 `WebsocketProvider`、`DocumentContextProvider`、`RightSidebarProvider`、`PortalContext`、`DragAndDropProvider`、`Toasts` 与 `Dialogs`），并在 `app/routes/authenticated.tsx` 将 `/home`、`/drafts`、`/archive`、`/trash`、`/settings` 与 `/doc/:documentSlug` 接入门户视图，同时落实旧路由兜底（`/settings/:subpath+` 在 `PortalShell` 内保留隐藏直达渲染旧 `SettingsRoutes`、`/search/:query?` 重定向 `/home` 并呼出预填命令面板、`/doc/new` 创建游离草稿跳转、`/collection/:collectionSlug/new` 重定向至领域页，公开路由保持不变；依赖 T020、T021、T022、T023、T024）

**Checkpoint**: User Story 1（MVP）完成，可独立验证首页、全局顶部导航、命令搜索、个人设置、草稿箱/归档/回收站流转及游离草稿单栏编辑与发布

---

## Phase 4: User Story 2 - 领域浏览页与知识单元卡片网格 (Priority: P1)

**Goal**: 实现领域双栏浏览体验、实体/虚拟「默认」分类管理与升格、1–5 列自适应知识单元卡片网格、独立 `summary` 编辑及同级拖拽排序

**Independent Test**: 点击顶栏任意领域进入领域浏览页，验证左栏无「分类」标题与「全部」项且默认选中第一项、历史平铺文集自动聚合进虚拟「默认」分类并在新建单元时升格、卡片 `···` 独立编辑 `summary` 持久化生效、宽屏 1–5 列铺满宽度且支持分类与卡片同级拖拽排序

### Implementation for User Story 2

- [X] T026 [P] [US2] 在 `app/portal/modals/CategoryFormModal.tsx` 实现新建/编辑分类弹窗（必填 `name` 聚焦与空提交 Toast 校验；新建时先调用 `documents.create` 创建空正文分类再按需调用 `doc.save({ summary })` 写入可选 `说明`，编辑时直接 `doc.save({ title, summary })`，避免新建空分类被 FR-006 误判为平铺知识单元）
- [X] T027 [P] [US2] 在 `app/portal/modals/UnitFormModal.tsx` 实现新建/编辑知识单元弹窗（必填 `title`、可选独立 `summary` 上限 `1000` 字符、当前领域内所属分类 `<select>`；当目标分类为 `__virtual_default__` 时调用 `promoteVirtualDefaultCategory` 完成升格与迁移；实体分类新建时先 `documents.create` 再按需 `doc.save({ summary })`，保存后直接跳转进入单元首页并聚焦正文；依赖 T009）
- [X] T028 [P] [US2] 在 `app/portal/modals/MoveTargetModal.tsx` 实现「移动到…」弹窗（支持知识单元跨分类移动与内部文档跨目标知识单元移动，调用 `documents.move`）
- [X] T029 [US2] 在 `app/portal/components/PortalCategorySidebar.tsx` 实现领域页左侧分类栏（桌面 `240px` / `<768px` `268px` 抽屉；直接渲染分类列表，不显示「分类」标题与「全部」聚合项，不放置草稿箱/归档/回收站；右侧单元计数在悬停时切换为 `···` 菜单含 `编辑名称与说明` / 非空拦截 `"分类下还有知识单元，请先移走"` 的 `删除分类`；虚拟「默认」分类隐藏 `···` 且禁用拖拽；采用 `.soft-active` + `.bar-active`；支持 `@dnd-kit/sortable` 同级拖拽排序并调用 `computeReorderApiIndex` + `ensureCollectionIndexSort`；底部提供 `+ 新建分类`；零图标；依赖 T008、T009、T014、T026）
- [X] T030 [US2] 在 `app/portal/scenes/PortalBrowseScene.tsx` 实现领域浏览页主区（挂载时调用 `collection.fetchDocuments()` 并分页拉取 `documents.fetchPage({ collectionId, limit: 100 })`；同步 URL `?category=<id>` 并默认选中首项；主区顶部展示分类标题、分类说明及右侧 `+ 新建知识单元`；下方卡片网格按 `<640/640/1024/1280/1536px` 自适应 `1–5` 列铺满宽度且支持 `@dnd-kit/sortable` 同分类内拖拽排序；卡片仅渲染纯文字标题 + 独立 `summary`/空占位 `"暂无简介"` + `更新于 ...`，零图标/零篇数/零箭头；悬停 `···` 菜单阻止事件冒泡进入卡片，支持编辑/移动/递归复制/`归档`/`删除`；空领域提示 `"这个领域还没有分类"`，空分类提示 `"这个分类还没有知识单元"`；依赖 T027、T028、T029）
- [X] T031 [US2] 在 `app/routes/authenticated.tsx` 将 `/collection/:collectionSlug` 路由接入 `PortalBrowseScene`（依赖 T030）

**Checkpoint**: User Story 2 完成，领域探索、分类与单元管理、虚拟「默认」升格及自适应卡片墙可独立验收

---

## Phase 5: User Story 3 - 知识单元三栏专注阅读与无缝编辑 (Priority: P1)

**Goal**: 将 `PortalDocumentScene` 扩展为完整知识单元三栏工作台：左栏隔离内部树与拖拽调宽、中栏原生无缝编辑/链接预览/底部三件套、右栏 `#article` ScrollSpy 本页目录、分类入口自动重定向及完整文档操作菜单

**Independent Test**: 打开任意含多级子文档、内部链接与标题大纲的知识单元，验证分类入口自动重定向至领域页、左栏完全隔离外部目录且零图标可拖拽调宽、原地输入无缝保存并在副栏显现状态提示、右栏 `本页目录` 随滚动同步高亮、底部下级文档/被引用/上下篇正常渲染、递归复制与删归档后自动退回上级

### Implementation for User Story 3

- [X] T032 [P] [US3] 在 `app/portal/hooks/useArticleScrollSpy.ts` 实现基于 `#article` 滚动容器的标题监听 Hook（读取 `documentContext.headings` 过滤 `h2`/`h3`，以距 `#article` 顶部 `90px` 判定激活项，距底 `<= 4px` 强制高亮末项，提供平滑滚动与 URL hash 更新）
- [X] T033 [US3] 在 `app/portal/components/PortalTableOfContents.tsx` 实现右侧常驻 `240px` 「本页目录」栏（`<1024px` 自动隐藏，`h2` `pl-2.5` / `h3` `pl-6` 缩进，激活项仅字体变 `--foreground` 加粗与左侧 `2px` `--primary` 竖线无底色，无标题时展示 `"当前文档暂无子标题"`；依赖 T032）
- [X] T034 [P] [US3] 在 `app/portal/components/PortalDocFooter.tsx` 实现正文底部按需渲染三件套：`下级文档`（1/2 列卡片，仅标题与相对 `updatedAt`，零图标）、`被引用`（调用 `documents.fetchRelationships(doc.id)` 排除自身与分类，展示引用者标题与完整路径）、`上一篇 / 下一篇`（2 列翻页导航，由 `flattenUnitDFS(unitRoot)` 驱动；依赖 T010）
- [X] T035 [P] [US3] 在 `app/portal/modals/HistoryModal.tsx` 实现历史版本弹窗/面板（调用 `revisions.fetchPage` 展示版本时间线，复用原生 `RevisionViewer` 差异预览与 `doc.restore({ revisionId })` 恢复）
- [X] T036 [US3] 在 `app/portal/components/PortalUnitSidebar.tsx` 实现三栏页左侧孤立目录栏（桌面默认 `264px` 经 `6px` `.resizer` 把手拖拽调节 `[200px, 440px]`、支持 `UiStore.sidebarCollapsed` 折叠与 `<768px` `268px` 抽屉；顶部独立固定区块展示 `15.5px` 粗体纯文字单元名点击回首页 + 右侧 `+` 新建文档 + 紧凑底部分割线；中部独立滚动区仅展示当前单元内部树，缩进 `16 + depth * 14` px 相对单元头略向右移，即使 DB 存有 `doc.icon` 也严格零图标，悬停右侧 `+` 建子文档，右侧 `chevron` 仅切换展开，支持 `@dnd-kit/sortable` 同级拖拽排序与 `.soft-active`/`.bar-active`；底部 `max-h-[34%]` 仅在 `siblings.length > 0` 时展示 `"同属「分类名」"` 快捷切换列表；依赖 T008、T009、T010）
- [X] T037 [US3] 在 `app/portal/scenes/PortalDocumentScene.tsx` 扩展完整三栏 `unit` 阅读与编辑工作台（含 FR-014 分类文档 `history.replace` 自动跳转领域页、草稿与三栏态复用右栏 `PortalTableOfContents`、集成原生 `HoverPreviews` 与 `Heading` `#` 锚点、底部渲染 `PortalDocFooter`、同文档重渲染保留 `#article` 与左栏 `scrollTop` 而切换文档重置、确保文档头部零“仅自己可见”/评论数/浏览人数/分享/协作者噪音，并完善副栏收藏星标、TOC 开关及 `···` 菜单含单元首页 `编辑名称与简介`、`全宽显示`、`历史版本`、`移动到…`、`创建副本` `{ recursive: true }`、`导出 Markdown`、`打印`、`归档`、`删除` 且移除当前浏览子树节点后自动退回父文档或所属分类 `browse` 页；依赖 T024、T027、T028、T033、T034、T035、T036）
- [X] T038 [US3] 在 `app/routes/authenticated.tsx` 补齐 `/doc/:documentSlug/edit` 与 `/doc/:documentSlug/history/:revisionId?` 路由并全部接入 `PortalDocumentScene`（依赖 T037）

**Checkpoint**: User Story 3 完成，三栏阅读/无缝编辑、草稿发布、反向链接、历史版本与子树级联操作可独立验收

---

## Phase 6: User Story 4 - 纯净个人化界面与视觉一致性 (Priority: P2)

**Goal**: 对齐 Light/Dark 主题对比度、响应式全断点适配、轻量 Toast 与全站文案纯净度，确保与 `prototype.html` 视觉 1:1 一致

**Independent Test**: 在 `390px`、`900px`、`1440px`、`2560px` 视口及浅色/深色模式下遍历全部 8 视图、6 菜单与 8 个弹窗组件（对应 7 类弹窗场景），确认无半屏截断、无开发注释或团队付费残留、所有高亮态均为低饱和半透明底色

### Implementation for User Story 4

- [X] T039 [P] [US4] 在 `app/portal/styles/PortalThemeStyle.ts` 与 `app/components/Toasts.tsx` 校验并微调浅/深色主题对比度、卡片悬停边框/阴影、低饱和选中态及右下角 Toast 定位样式（`bottom-5 right-5`、`z-index: 80`、`2200ms` 淡出）
- [X] T040 [P] [US4] 在 `app/portal/PortalShell.tsx`、`app/portal/scenes/PortalBrowseScene.tsx` 与 `app/portal/scenes/PortalDocumentScene.tsx` 校验全部响应式断点行为（`<640px` 搜索仅图标、`<768px` 抽屉 `z-50` + 遮罩 `z-40` + `.doc-wrap` `28px 20px 100px` + 选定/遮罩/`Esc`/升宽自动关闭、`<1024px` 隐藏右栏 TOC 与按钮、`1440px`/`2560px+` 全宽铺满）
- [X] T041 [US4] 全面巡检 `app/portal/` 下全部场景、弹窗与菜单，清除任何团队协作/权限/分享/计费/开发注释残留文案，核实全站仅一级领域保留图标及空状态文案与 `contracts/routes-and-shell.md` 完全一致（依赖 T039、T040）

**Checkpoint**: User Story 4 完成，全站达到原型级视觉一致性与纯净个人体验

---

## Phase 7: Polish & Cross-Cutting Verification

**Purpose**: 跨故事静态检查、自动化单测与端到端多断点验收

- [X] T042 [P] 执行 `yarn tsc`、`yarn lint` 与 `yarn format:check` 检查全部修改与新增的 `app/`、`server/` 文件并修复任何报错
- [X] T043 [P] 执行定向 Vitest 测试（`yarn test server/routes/api/documents/documents.test.ts` 与 `yarn test app/portal/`）确保全部用例通过
- [ ] T044 按 `specs/001-personal-portal-ui/quickstart.md` 在 `390px`、`900px`、`1440px`、`2560px` 视口与浅/深色主题下逐项跑通全部 5 组端到端验收场景

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: 无前置依赖，可立即开始
- **Foundational (Phase 2)**: 依赖 Phase 1 完成——阻塞全部 User Story（Phase 3–6）
- **User Stories (Phase 3–6)**: 均依赖 Phase 2 完成；其中 `US1`、`US2`、`US3` 为 P1 核心路径，建议按 `US1` → `US2` → `US3` 顺序或由多人并行推进（`US2`/`US3` 弹窗与组件可与 `US1` 并行编写），`US4`（P2）在 `US1`–`US3` 完成后执行收口巡检
- **Polish (Phase 7)**: 依赖全部目标 User Story 完成

### User Story Dependencies

- **US1 (P1 - 门户首页与全局导航)**: Phase 2 完成后即可启动，提供 `PortalShell`、个人实用视图、游离草稿单栏舞台与主路由入口（含旧路由兜底）
- **US2 (P1 - 领域浏览页与卡片网格)**: 依赖 Phase 2 的 `hierarchy.ts` / `reorder.ts`；挂载路由时接入 `AuthenticatedRoutes`（可与 US1 并行开发弹窗组件）
- **US3 (P1 - 三栏阅读工作台)**: 依赖 Phase 2 的 `hierarchy.ts` / `tree.ts` / `useSubbarAutoHide`，并在 `T024`、`T027`、`T028` 基础上扩展三栏舞台与原生阅读/编辑能力
- **US4 (P2 - 纯净个人化与视觉一致性)**: 覆盖全门户组件，在 `US1`–`US3` 完成后统一打磨验收

### Parallel Opportunities

- **Phase 2 内并行组**: `(T003, T004, T006)` 后端/前端字段定义、`(T008, T009, T010)` 纯函数工具、`(T012, T013)` Hooks 与基础弹窗可高度并行
- **US1 内并行组**: `(T014, T015, T016)` 与 `(T021, T023)` 可独立并行开发
- **US2 内并行组**: `(T026, T027, T028)` 三个领域/单元弹窗可并行开发
- **US3 内并行组**: `(T032, T034, T035)` ScrollSpy Hook、底部三件套与历史弹窗可并行开发
- **Phase 7 内并行组**: `(T042, T043)` 类型/Lint 检查与 Vitest 自动化测试可并行执行

---

## Parallel Example: User Story 1 & User Story 3

```bash
# US1 并行启动独立视图与弹窗：
Task: "T014 [P] [US1] Implement PortalContextMenus in app/portal/components/PortalContextMenus.tsx"
Task: "T015 [P] [US1] Implement DomainFormModal in app/portal/modals/DomainFormModal.tsx"
Task: "T016 [P] [US1] Implement PublishDraftModal in app/portal/modals/PublishDraftModal.tsx"
Task: "T021 [P] [US1] Implement PortalHomeScene in app/portal/scenes/PortalHomeScene.tsx"
Task: "T023 [P] [US1] Implement PortalSettingsScene in app/portal/scenes/PortalSettingsScene.tsx"

# US3 并行启动三栏外围模块：
Task: "T032 [P] [US3] Implement useArticleScrollSpy in app/portal/hooks/useArticleScrollSpy.ts"
Task: "T034 [P] [US3] Implement PortalDocFooter in app/portal/components/PortalDocFooter.tsx"
Task: "T035 [P] [US3] Implement HistoryModal in app/portal/modals/HistoryModal.tsx"
```

---

## Implementation Strategy

### MVP First (Phase 1 + Phase 2 + User Story 1)

1. 完成 **Phase 1 (Setup)** 与 **Phase 2 (Foundational)**：打通 `Document.summary` 更新 API、四层层级与升格工具函数及单元测试
2. 完成 **Phase 3 (US1)**：交付全局 Topbar/Subbar、`⌘K` 命令搜索、首页、草稿箱/归档/回收站、个人设置与游离草稿单栏编辑/发布（含旧路由兜底）
3. **STOP and VALIDATE**: 独立验证 US1 全局导航、首页板块、游离草稿发布与个人实用视图流转

### Incremental Delivery

1. Setup + Foundational → 基础能力与单测就绪
2. **US1** → 全局门户壳层、首页、个人实用页与游离草稿单栏编辑上线（MVP!）
3. **US2** → 领域双栏浏览、虚拟「默认」分类升格与 1–5 列知识单元卡片网格上线
4. **US3** → 三栏知识单元工作台、无缝编辑、ScrollSpy 目录、底部三件套与完整文档操作上线
5. **US4 + Polish** → 响应式/明暗主题收口、`yarn tsc` / `yarn lint` / Vitest 与 `quickstart.md` 端到端全量验收


---

## Phase 8: Convergence

- [X] T045 Fetch each collection's document tree via `col.fetchDocuments()` in `app/portal/PortalShell.tsx` and `app/portal/scenes/PortalHomeScene.tsx` so domain card unit counts, `Continue Reading`, `Recent Updates`, and `⌘K` (`app/portal/components/PortalCommandPalette.tsx`) render accurate counts and full `Domain / Category / Unit` paths on fresh page load per US1/AC1, FR-004 (partial)
- [X] T046 Wire `documentContext.hasUnsyncedChanges` and `<EditorComponent>` `onFileUploadStart`/`onFileUploadStop` callbacks into the Subbar save indicator in `app/portal/scenes/PortalDocumentScene.tsx` so Y.js body edits and attachment uploads transition between `保存中…` and `已保存` per US3/AC4, FR-010 (partial)
- [X] T047 Navigate back to `document.path` via `history.replace(document.path)` when closing `HistoryModal` (`onOpenChange(false)`) in `app/portal/scenes/PortalDocumentScene.tsx` when opened on `/doc/:slug/history/:revisionId?`, so closing history exits read-only revision mode per US3/AC5, FR-013, plan: contracts/routes-and-shell.md §1 (contradicts)
- [X] T048 Call `collections.get(targetCollectionId)?.fetchDocuments({ force: true })` after publishing a draft in `app/portal/modals/PublishDraftModal.tsx`, `app/portal/scenes/PortalDocumentScene.tsx`, and `app/portal/scenes/PortalUtilityScenes.tsx`, and prevent false-success toast/publish no-op on empty drafts in `PortalDocumentScene.tsx` per US1/AC3, FR-015 (partial)
- [X] T049 Pass the user's `UserPreference.FullWidthDocuments` preference as `fullWidth` across all portal document creation paths (`app/portal/modals/UnitFormModal.tsx`, `app/portal/utils/reorder.ts`, `app/portal/components/PortalUnitSidebar.tsx`, `app/portal/scenes/PortalDocumentScene.tsx`, `app/portal/scenes/PortalUtilityScenes.tsx`, `app/portal/components/PortalCommandPalette.tsx`, and `app/routes/authenticated.tsx`) per US1/AC2, FR-015 (missing)
- [X] T050 Add the `"收起侧栏" / "展开侧栏"` (`Ctrl+.`) command to `baseCommands` in `app/portal/components/PortalCommandPalette.tsx` per US1/AC5 (missing)
- [X] T051 Link the Domain breadcrumb in `app/portal/scenes/PortalDocumentScene.tsx` to enter the Domain's default first category (resetting/specifying `?category=` instead of falling back to `portal.getSelectedCategory(collection.id)`) per US1/AC4, FR-003, plan: contracts/routes-and-shell.md §4.1 (contradicts)
- [X] T052 Wrap legacy `SettingsRoutes` in an `overflow-y: auto` scroll container and reset Subbar state when mounting legacy settings routes in `app/routes/authenticated.tsx` so long pages scroll properly inside `PortalShell` without stale breadcrumbs per FR-013, plan: contracts/routes-and-shell.md §1 (partial)
- [X] T053 Add a safe domain icon display helper using `determineIconType` from `shared/utils/icon.ts` and apply it across portal domain icon render sites (`PortalTopbar.tsx`, `PortalHomeScene.tsx`, `PortalBrowseScene.tsx`, `PortalDocumentScene.tsx`, `PortalCommandPalette.tsx`, `PortalDocFooter.tsx`, `MoveTargetModal.tsx`, `PublishDraftModal.tsx`, `DomainFormModal.tsx`, `PortalUtilityScenes.tsx`) so non-Emoji Outline icons (SVG names / custom UUIDs) fall back cleanly instead of rendering raw strings per FR-001, Constitution I/IV (partial)
- [X] T054 Update the Subbar `···` overflow menu in `app/portal/scenes/PortalDocumentScene.tsx` to render `恢复` / `彻底删除` instead of active-document actions when viewing an archived or trashed document (`document.isArchived || document.isDeleted`) per plan: data-model.md §2.3 (partial)


---

## Phase 9: Convergence

- [X] T055 Stop synthetic click event propagation on `<DropdownContent>` and `<ContextContent>` (`onClick={(e) => e.stopPropagation()}`) in `app/portal/components/PortalContextMenus.tsx` so clicking menu items inside unit cards (`app/portal/scenes/PortalBrowseScene.tsx`), category rows (`app/portal/components/PortalCategorySidebar.tsx`), or domain chips (`app/portal/components/PortalTopbar.tsx`) does not bubble through React portals and trigger host navigation per US2/AC3, FR-007, US2/AC1 (contradicts)
- [X] T056 Remove the `"全宽显示"` (`full-width`) menu item from the `document.isArchived || document.isDeleted` branch of `menuItems` in `app/portal/scenes/PortalDocumentScene.tsx` because `POST /api/documents.update` rejects inactive documents with 403 (`server/policies/document.ts`) per T054, plan: data-model.md §2.3 (contradicts)
- [X] T057 Wrap `MoveTargetModal` (`app/portal/modals/MoveTargetModal.tsx`) and `PublishDraftModal` (`app/portal/modals/PublishDraftModal.tsx`) with MobX `observer(...)` so target `<select>` options re-render reactively after asynchronous collection/document store hydration per US2/AC3, US3/AC5, plan: contracts/routes-and-shell.md §4.3 (partial)
