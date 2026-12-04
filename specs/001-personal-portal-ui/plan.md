# Implementation Plan: 个人知识门户与三栏阅读界面

**Branch**: `custom` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-personal-portal-ui/spec.md`

## Summary

围绕“领域（Collection）→ 分类（第 1 层 Document）→ 知识单元（第 2 层 Document）→ 内部文档树（第 3 层+ Document）”四层知识架构，将 Outline 改造为纯个人自用、1:1 对齐 [prototype.html](prototype.html) 的知识门户与三栏专注阅读/编辑工作台。技术上采用“纯前端 UI 壳层隔离 + 单一既有字段更新开放”方案：前端在 `app/portal/` 内构建独立壳层与全部门户视图，无缝复用 Outline 原生 `DataLoader`、`useDocumentSave`、ProseMirror/Y.js 编辑器、反向链接与历史版本引擎；后端仅按宪法例外条款在 `documents.update` 中增量开放既有 `documents.summary` 列的写入（保持 `documents.create` 与 `presentDocument` 原样不变），零数据库结构变更。

## Technical Context

**Language/Version**: TypeScript 5.x（严格模式，禁止 `any`）、Node.js（`>=22.23.5` / `>=24.22.3`）

**Primary Dependencies**: React、React Router v5、MobX & mobx-react、Styled Components、`@dnd-kit/core` + `@dnd-kit/sortable`、`@radix-ui/react-*`、`sonner`、ProseMirror + Y.js（原生编辑器复用）、Koa + Zod + Sequelize（后端）

**Storage**: PostgreSQL（复用既有 `collections`、`documents`、`revisions`、`stars`、`relationships` 表，无迁移）+ Redis（缓存、会话、限流）

**Testing**: Vitest（`yarn test` 定向测试）、Oxlint（`yarn lint`）、oxfmt（`yarn format`）、TypeScript（`yarn tsc`）

**Target Platform**: 现代桌面与移动 Web 浏览器（覆盖 `< 768px` 移动端抽屉、`< 1024px` 平板、`1440px` 笔记本及 `2560px+` 超宽桌面视口）

**Project Type**: 全栈 Web 单体仓库（Monorepo：前端壳层定制为主，附 3 处既有文档更新 API/Model 增量文件改动）

**Performance Goals**: 首屏视口锁定 `100vh` 无整页抖动；滚动隐藏副栏与 `#article` TOC ScrollSpy 保持 60fps；`⌘K` 搜索防抖实时响应；列表与目录行组件通过 `observer` 与稳定 props 避免不必要重渲染

**Constraints**: 严格遵守宪法 Principle II（不修改数据库 Schema 与 ProseMirror 编辑器内核）；`Document.summary` 上限 `1000` 字符；左栏拖拽宽度 `[200px, 440px]`；全站除一级领域外零文档图标；`#article` 作为独立滚动容器替代 `window` 滚动监听

**Scale/Scope**: 单人自用个人知识库规模；覆盖 `home`、`browse`、`unit`、`draft`、`drafts`、`archive`、`trash`、`settings` 共 8 个门户视图、6 类上下文菜单、8 个弹窗组件（对应 7 类弹窗场景）及 `⌘K` 全局命令面板

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 核心原则 | 设计前校验（Pre-Design） | 设计后复核（Post-Design） | 状态 |
|---|---|---|---|
| **I. User Experience Supreme (NON-NEGOTIABLE)** | 彻底剥离团队协作、邀请、权限、评论、付费升级与开发注释；按原型建立低饱和高亮、滚动自动隐藏副栏与三栏专注工作台 | 8 视图、8 个弹窗组件（对应 7 类弹窗场景）、6 菜单、`⌘K` 面板与移动端抽屉均对齐原型 1:1 交互，无任何多用户/商业化残留 | **PASS** |
| **II. Shell-Only Customization** | 前端布局与交互收敛在 `app/portal/`；仅需验证 `Document.summary` 是否属于既有模型字段的允许例外 | 核实 `documents.summary` 列已在基线 Schema 存在；仅增量开放既有 `documents.update` 写入（`documents.create` 与 `presentDocument` 原样不变，不改 DB Schema，不改 `app/editor/`、`shared/editor/`） | **PASS**（符合 v1.1.1 例外条款） |
| **III. Three-Tier Knowledge Architecture** | 实体无损映射为领域/分类/知识单元/内部树；三栏左栏严格隔离当前单元树 | `hierarchy.ts` 与 `classifyCollectionRoots` 直接映射 `Collection` 与 `Document` 树，含虚拟「默认」分类兼容及升格，无第二套内容库 | **PASS** |
| **IV. Minimalist & Prototype-Aligned UI** | 采用全宽 1–5 列响应式网格、可点击超链接面包屑、右置折叠箭头、低饱和选中态及纯文字单元视图 | `PortalThemeStyle` 注入原型 Light/Dark 令牌；强制全站除领域外零图标（忽略已有 `document.icon`） | **PASS** |
| **V. Simplicity & Branch Discipline** | 所有改动留在 `custom` 分支，`main` 保持上游纯净；复用 `@dnd-kit`、`sonner`、原生 `DataLoader` 与 `useDocumentSave` | 零自造编辑器或存储层，零向后兼容垫片；最小改动接入 `AuthenticatedLayout.tsx` 与 `authenticated.tsx` | **PASS** |

## Project Structure

### Documentation (this feature)

```text
specs/001-personal-portal-ui/
├── spec.md                              # 需求规格（含 2026-11-25 与 2026-12-02 澄清）
├── prototype.html                       # 1:1 视觉与交互基线原型
├── plan.md                              # 本文件（$speckit-plan 输出）
├── research.md                          # Phase 0 技术调研与架构决策
├── data-model.md                        # Phase 1 四层实体映射、分类与升格状态机
├── quickstart.md                        # Phase 1 验证与端到端验收指南
└── contracts/
    ├── api-document-summary.md          # Document.summary 增量开放契约与既有 API 复用矩阵
    └── routes-and-shell.md              # 8 视图路由、断点几何、设计令牌与交互契约
```

### Source Code (repository root)

```text
# 新增内聚门户前端模块（Shell-Only 定制主体）
app/portal/
├── PortalShell.tsx                      # 全局顶栏(Topbar)、副栏(Subbar)、状态上下文与响应式抽屉宿主页
├── styles/
│   └── PortalThemeStyle.ts              # 原型 Light/Dark CSS 变量、.soft-hover/.soft-active/.bar-active 与排版样式
├── utils/
│   ├── hierarchy.ts                     # 四层层级解析(resolveDocumentTier)、根分类(classifyCollectionRoots)、虚拟默认升格判断
│   ├── reorder.ts                       # 同级拖拽排序索引换算(computeReorderApiIndex)与平铺单元迁移辅助
│   ├── tree.ts                          # 单元前序 DFS 扁平化(上一篇/下一篇)、祖先展开链、纯文本摘要提取
│   └── hierarchy.test.ts                # 核心纯函数 Vitest 单元测试
├── hooks/
│   ├── useSubbarAutoHide.ts             # 监听 #article 滚动自动显隐副栏（>120px & ±6px 阈值）
│   ├── usePortalShortcuts.ts            # 全局快捷键（⌘K/Ctrl+K、Ctrl+.、?、Esc）
│   └── useArticleScrollSpy.ts           # 基于 #article 容器的标题提取与 ScrollSpy 同步高亮
├── components/
│   ├── PortalTopbar.tsx                 # Brand(Fei Wiki)、领域横向栏(右键菜单/+) 、搜索触发器、头像菜单与实时计数
│   ├── PortalSubbar.tsx                 # 超链接面包屑、抽屉/折叠按钮、保存态、收藏、TOC 开关与上下文操作区
│   ├── PortalCommandPalette.tsx         # ⌘K 搜索与命令面板（最近浏览、上下文命令、防抖全文检索、<mark> 高亮）
│   ├── PortalTableOfContents.tsx        # 右侧常驻「本页目录」（h2/h3 缩进、无标题占位）
│   ├── PortalUnitSidebar.tsx            # 三栏左栏（固定粗体单元头/+、紧凑分割线、孤立内部树、同属分类切换、右边缘调宽）
│   ├── PortalCategorySidebar.tsx        # 领域页左侧分类栏（无标题/无全部、选中指示条、悬停···、同级拖拽、+新建分类）
│   ├── PortalDocFooter.tsx              # 正文底部三件套（下级文档 2 列卡、被引用反链列表、上一篇/下一篇）
│   └── PortalContextMenus.tsx           # 6 类原生定位 Popover 上下文菜单
├── modals/
│   ├── DomainFormModal.tsx              # 新建/编辑领域（Emoji 图标、名称、简介）
│   ├── CategoryFormModal.tsx            # 新建/编辑分类（名称、说明写入 summary）
│   ├── UnitFormModal.tsx                # 新建/编辑知识单元（名称、独立 summary、分类选择，支持虚拟「默认」升格）
│   ├── MoveTargetModal.tsx              # 移动到…（单元跨分类 / 文档跨单元）
│   ├── PublishDraftModal.tsx            # 归类并发布草稿到目标知识单元
│   ├── ConfirmDeleteModal.tsx           # 统一删除/彻底删除/清空回收站确认弹窗
│   ├── HistoryModal.tsx                 # 历史版本时间线查看与恢复（复用 RevisionViewer）
│   └── ShortcutsModal.tsx               # 键盘快捷键说明弹窗（? 触发）
└── scenes/
    ├── PortalHomeScene.tsx              # 首页（继续阅读、收藏、知识领域、最近更新）
    ├── PortalBrowseScene.tsx            # 领域浏览页（自适应 1–5 列知识单元卡片网格、空状态、同分类拖拽）
    ├── PortalDocumentScene.tsx          # 文档统一入口（按层级路由重定向分类、承载三栏 unit 舞台与单栏 draft 舞台）
    ├── PortalUtilityScenes.tsx          # 草稿箱、归档、回收站居中单栏实用视图
    └── PortalSettingsScene.tsx          # 个人设置（显示名称、深色模式、默认全宽、全库 Markdown 导出）

# 最小化既有文件接入点（仅壳层路由替换 + summary 更新开放）
app/components/AuthenticatedLayout.tsx   # 挂载 PortalShell 与 PortalCommandPalette（替代旧版 Layout/Sidebar/CommandBar）
app/routes/authenticated.tsx             # 挂载门户视图并处理旧路由兜底（/settings/:subpath+、/search/:query?、/doc/new、/collection/:slug/new）
app/models/Document.ts                   # 新增 @Field @observable summary: string | null = null

server/models/Document.ts                # summary 属性放宽为 string | null 并添加 @AllowNull
server/routes/api/documents/schema.ts    # DocumentsUpdateSchema 接收可选 summary（不改动 DocumentsCreateSchema）
server/commands/documentUpdater.ts       # Props 与 document.fill 写入 summary
```

**Structure Decision**: 采用 Outline 原生前后端一体仓库结构，所有新界面、状态与工具函数均内聚在 `app/portal/`，仅通过 `AuthenticatedLayout.tsx`、`authenticated.tsx` 与 `app/models/Document.ts` 接入前端既有体系，并在 `server/` 3 个文件中完成 `Document.summary` 既有字段的更新写支持（含对应 API 测试补全）。

## Implementation Phases Overview

1. **Phase A — 后端与模型基础（`Document.summary` 更新开放）**：完成 `server/` 3 文件与 `app/models/Document.ts` 的 `summary` 更新支持及 `documents.test.ts` 单元测试验证（详见 [contracts/api-document-summary.md](contracts/api-document-summary.md)）。
2. **Phase B — 门户壳层、设计令牌与路由骨架**：实现 `PortalThemeStyle`、`PortalShell`、`PortalTopbar`、`PortalSubbar`、`PortalCommandPalette`、`useSubbarAutoHide`、`usePortalShortcuts` 及移动端抽屉，替换 `AuthenticatedLayout.tsx` 与 `authenticated.tsx` 的壳层渲染并处理旧路由兜底（详见 [contracts/routes-and-shell.md](contracts/routes-and-shell.md)）。
3. **Phase C — 四层层级引擎、门户首页与游离草稿**：实现 `hierarchy.ts`、`reorder.ts`、`tree.ts` 及其 Vitest 单测，完成 `PortalHomeScene`、`PortalUtilityScenes`、`PortalSettingsScene`、草稿单栏舞台与 8 个弹窗组件（对应 7 类弹窗场景）基础能力（详见 [data-model.md](data-model.md)）。
4. **Phase D — 领域浏览页与虚拟「默认」升格**：实现 `PortalBrowseScene`、`PortalCategorySidebar`、自适应 1–5 列卡片墙、独立简介编辑、同级 `@dnd-kit` 拖拽排序及虚拟「默认」分类自动创建与平铺收拢升格（详见 [research.md](research.md#2-混合平铺文集的层级分类与虚拟默认分类升格fr-006原型差异说明)）。
5. **Phase E — 三栏阅读工作台与无缝编辑器集成**：实现 `PortalDocumentScene`（含分类自动重定向）、`PortalUnitSidebar`（固定粗体单元头、紧凑分割线、孤立树、右置箭头、同属切换、拖拽调宽）、`PortalTableOfContents`（`#article` ScrollSpy）、`PortalDocFooter`（下级文档/反向链接/上下篇）与完整原生编辑/保存状态流转。
6. **Phase F — 个人实用视图、游离草稿与端到端校验**：实现 `PortalUtilityScenes`（草稿箱/归档/回收站）、游离草稿单栏编辑与「归类并发布」、`PortalSettingsScene`，按 [quickstart.md](quickstart.md) 完成 `yarn tsc`、`yarn lint`、单元测试与明暗主题/多断点验收。

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

无违规项（Constitution Check 全部通过）。
