# UI & Route Contract: 个人知识门户壳层、路由与视觉规范

**Feature Branch**: `custom` | **Date**: 2026-12-02 | **Spec**: [../spec.md](../spec.md) | **Baseline**: [../prototype.html](../prototype.html)

本契约定义个人知识门户的前端路由映射、视口与响应式几何规范、设计令牌（Design Tokens）、交互面板/菜单/弹窗契约以及全站零图标约束，作为 `app/portal/` 实现与验收的 1:1 契约。

---

## 1. 路由与 8 视图映射契约（Routes & Views）

| 视图代号 | URL 路由 | Subbar 形态 | 主工作区结构 | 特殊路由规则 |
|---|---|---|---|---|
| `home` | `/home`（及 `/dashboard`、`/starred` 重定向） | **隐藏** | `max-w-6xl`（`1152px`）居中滚动单栏：继续阅读（最多 4 张，无记录隐藏）→ 收藏（无记录隐藏）→ 知识领域网格 → 最近更新（最多 8 项） | 点击顶栏 `Fei Wiki` 始终回到 `/home` |
| `browse` | `/collection/:collectionSlug?category=:categoryId` | 左：`md:hidden` 抽屉钮 + `首页 / 领域 / 分类`<br>右：空 | 左分类栏（`240px`，桌面常驻）+ 右侧自适应卡片墙（`1~5` 列铺满宽度） | 无 `:categoryId` 时默认选中第一个分类（实体优先，否则虚拟「默认」）；无「分类」标题与「全部」项 |
| `unit` | `/doc/:documentSlug`（及 `/doc/:documentSlug/history/:revisionId?`） | 左：侧栏折叠/抽屉钮 + `首页 / 领域 / 分类 / 单元[/祖先…]`<br>右：保存态 + 收藏星标 + TOC 开关（`lg` 起）+ `···` 菜单 | 左栏目录树（默认 `264px`，可拖拽 `200~440px`）+ 中栏 `#article`（`.doc-wrap` `46em` / 全宽 `none`）+ 右栏 TOC（`240px`，`lg` 起） | **FR-014 层级拦截**：若加载文档判定为 `category`，立即 `history.replace` 至 `/collection/:slug?category=:docId`；若为 `draft`，切换至 `draft` 舞台 |
| `draft` | `/doc/:documentSlug`（未发布草稿） | 左：`首页 / 草稿箱 / [未归类草稿 \| 领域 / 单元]`<br>右：保存态 + `归类并发布`（或 `发布到单元`）+ TOC 开关 + `···` | **无左栏目录树**；中栏 `#article` 编辑区 + 右栏 TOC（`240px`，`lg` 起）；元信息栏显示 `草稿` 徽标与归属提示 | `unit` 与 `draft` 视图下 `#article` 向下滚动触发 Subbar 自动隐藏 |
| `drafts` | `/drafts` | 左：`首页 / 草稿箱`<br>右：`+ 新建草稿` 按钮 | `max-w-4xl`（`896px`）居中单栏列表 | 列表行按钮按是否预设归属显示「归类发布」或「发布」 |
| `archive` | `/archive` | 左：`首页 / 归档`<br>右：空 | `max-w-4xl` 居中单栏列表（含 `知识单元`/`文档` 类型徽标、「恢复」、「删除」） | 恢复按「原位置 → 原领域 → 首个活跃领域」回退 |
| `trash` | `/trash` | 左：`首页 / 回收站`<br>右：有数据时显示红色 `清空回收站` | `max-w-4xl` 居中单栏列表（保留 30 天提示、「恢复」、「彻底删除」） | 彻底删除与清空回收站必须弹出确认框 |
| `settings` | `/settings`（子路径统一收敛） | 左：`首页 / 设置`<br>右：空 | `max-w-4xl` 居中 3 组设置卡（显示名称 + 深色模式；无缝编辑只读说明 + 默认全宽阅读；导出全库 Markdown） | 彻底隐藏旧版团队/成员/权限/计费/API 等多租户与商业化设置页 |

> **既有未列入上表的认证路由兜底规则**：
> - `/settings/:subpath+`：保留隐藏直达（不出现在任何菜单或导航中），仍在 `PortalShell` 内渲染旧版 `SettingsRoutes`，确保个人自用下的 API Key 管理或批量导入等低频功能不被锁死；
> - `/search/:query?`：重定向至 `/home` 并自动呼出预填 `:query` 的 `PortalCommandPalette`；
> - `/doc/new`：自动创建一篇游离草稿（`collectionId: null`）并跳转至对应 `/doc/:documentSlug` 草稿编辑页；
> - `/collection/:collectionSlug/new`：重定向至 `/collection/:collectionSlug` 领域浏览页；
> - 公共路由 `/`, `/logout`, `/s/:shareId`, `/oauth/authorize` 保持原生行为不变。

---

## 2. 布局几何与响应式断点契约（Geometry & Breakpoints）

### 2.1 全局壳层与滚动容器
- **视口锁定**：`#portal-app { display: flex; flex-direction: column; height: 100vh; overflow: hidden; }`
- **Topbar（`48px`）**：`shrink-0`，底边框 `1px solid var(--border)`，背景 `var(--card)`。
  - 左：Brand（`24×24px` 圆角 `6px` `F` 标识 + `14px semibold` `Fei Wiki`）→ 分隔线 → 横向滚动领域栏（每项 `h-8 px-2.5 rounded-md text-[13px]`，末尾 `+` 按钮 `22×22px`）。
  - 右：搜索框（`<640px` 仅图标；`640~767px` `176px`；`>=768px` `224px` 含 `⌘K`）+ 头像按钮（`32×32px` 圆形）。
- **Subbar（`44px`）**：`max-height: 44px`，背景 `var(--background)`，底边框 `1px solid var(--border)`，过渡 `max-height .2s ease, opacity .2s ease`。
  - **自动隐藏条件**（仅 `unit` / `draft` 视图监听 `#article`）：`scrollTop > lastScrollTop + 6 && scrollTop > 120` 时隐藏（`max-height: 0; opacity: 0; border-bottom-color: transparent`）；`scrollTop < lastScrollTop - 6` 时恢复；切换文档或草稿时重置为显示。
- **左栏调宽（仅 `unit` 桌面端）**：默认 `264px`，拖拽把手宽 `6px`（`right: -3px`），有效范围 `[200px, 440px]`。

### 2.2 响应式断点与网格列数
- **`< 768px`（移动端）**：
  - `browse` 分类栏与 `unit` 目录树默认隐藏；点击 Subbar 左侧按钮呼出覆盖式抽屉（`fixed inset-y-0 left-0 z-50 w-[268px]` + 遮罩 `fixed inset-0 z-40 bg-black/40`）。
  - 选定目标、点击遮罩、按 `Esc` 或视口放大至 `>= 768px` 时自动关闭抽屉。
  - `.doc-wrap` 内边距从 `44px 48px 140px` 收缩为 `28px 20px 100px`；拖拽把手隐藏。
- **`< 1024px`（平板/窄屏）**：
  - 右侧 `本页目录` 栏（`240px`）与 Subbar 右侧目录开关按钮自动隐藏。
- **网格列数**：
  - **领域页卡片墙**：`1` 列（`<640px`）→ `2` 列（`>=640px`）→ `3` 列（`>=1024px`）→ `4` 列（`>=1280px`）→ `5` 列（`>=1536px`），间距 `16px`。
  - **首页「继续阅读」与「知识领域」**：`1`（`<640px`）→ `2`（`>=640px`）→ `4`（`>=1024px`）。
  - **首页「收藏」**：`1`（`<768px`）→ `2`（`>=768px`）→ `3`（`>=1024px`）。
  - **文档底部「下级文档」**：`1`（`<640px`）→ `2`（`>=640px`）；**「上一篇 / 下一篇」**：固定 `2` 列。

### 2.3 Z-Index 层级表
`5`（侧栏拖拽条 `.resizer`） → `40`（移动端抽屉遮罩 / 标题锚点 `#`） → `50`（移动端抽屉 `<aside>` / 搜索命令面板 / Modal 遮罩） → `65`（内链预览卡） → `70`（Popover 上下文菜单） → `80`（Toast 轻提示）。

---

## 3. 设计令牌契约（Design Tokens）

| CSS 变量 | Light Mode | Dark Mode | 语义 |
|---|---|---|---|
| `--background` | `#ffffff` | `#0f1115` | 页面、Subbar、输入框底色 |
| `--content` | `#ffffff` | `#111318` | 阅读/编辑中栏背景 |
| `--card` | `#f8fafc` | `#171a21` | Topbar、卡片、弹窗、Popover、代码块背景 |
| `--sidebar` | `#f6f7f9` | `#13161b` | 左侧分类栏与单元目录树背景 |
| `--border` | `#e5e7eb` | `#262b35` | 主边框、卡片边框 |
| `--card-border` | `#eef0f3` | `#1e232c` | 内部分割线、列表项分隔线 |
| `--foreground` | `#111827` | `#e5e7eb` | 主文字 |
| `--muted-foreground` | `#6b7280` | `#9ca3af` | 次要信息、时间、路径 |
| `--placeholder` | `#9ca3af` | `#6b7280` | 占位提示文字 |
| `--code-foreground` | `#1f2937` | `#d1d5db` | 代码块文字 |
| `--primary` | `#2563eb` | `#3b82f6` | 主按钮、左侧 `2px` 指示条、拖拽线 |
| `--primary-foreground` | `#ffffff` | `#ffffff` | 主按钮文字 |
| `--accent` | `#f1f3f6` | `#20242d` | 行内代码、`<kbd>`、小徽章底色 |
| `--link` | `#2563eb` | `#60a5fa` | 面包屑悬停、内链、锚点悬停 |

交互态约定：
- **悬停（`.soft-hover:hover`）**：`color-mix(in srgb, var(--foreground) 5%, transparent)`
- **选中（`.soft-active`）**：`color-mix(in srgb, var(--foreground) 8%, transparent)` + 左侧 `2px` `--primary` 竖线（`.bar-active::before`）
- **TOC 高亮**：文字变 `--foreground`（`font-weight: 500`）+ 左侧 `2px` `--primary` 竖线（无背景底色）
- **高亮标记**：搜索命中 `<mark>` 使用 `color-mix(in srgb, #facc15 45%, transparent)`；实心收藏星标 `#f5b301`；危险操作文字 `#ef4444` / 按钮 `#dc2626`。

---

## 4. 交互组件、菜单、弹窗与零图标契约

### 4.1 面包屑超链接目标（FR-003）
所有非末级面包屑节点均为可点击超链接（悬停显示 `--link` 色与 `underline`）：
- `首页` → `/home`
- `领域`（带领域图标）→ 该领域默认第一个分类视图
- `分类` → `/collection/:slug?category=:catId`（虚拟「默认」使用 `?category=__virtual_default__`）
- `知识单元` / `上级文档` → 对应文档三栏页

### 4.2 6 类上下文菜单清单
1. **Topbar 领域右键菜单**：`编辑领域` | `删除领域`（非空拦截）。
2. **领域页分类 `···` 菜单**（悬停替换计数）：`编辑名称与说明` | `删除分类`（虚拟「默认」不显示此菜单；实体分类非空拦截）。
3. **知识单元卡片 `···` 菜单**（悬停显现，点击阻止冒泡）：`编辑名称与简介`、`移动到…`、`创建副本` | `归档`、`删除`。
4. **三栏页 Subbar `···` 菜单**：（单元首页首项附 `编辑名称与简介`）`全宽显示`（✓）、`历史版本` | `移动到…`、`创建副本`、`导出 Markdown`、`打印` | `归档`、`删除`。
5. **草稿页 Subbar `···` 菜单**：`全宽显示`（✓）、`归类并发布…`、`导出 Markdown` | `删除草稿`。
6. **Topbar 头像下拉菜单**：`草稿箱 (n)`、`归档 (n)`、`回收站 (n)` | `深色模式`（✓）、`键盘快捷键 (?)`、`设置`。

### 4.3 7 类弹窗清单
1. **领域表单**（新建/编辑）：图标（Emoji，默认 `📁`）、名称（必填）、简介（textarea）。
2. **分类表单**（新建/编辑）：名称（必填）、说明（textarea，写入 `summary`）。
3. **知识单元表单**（新建/编辑）：名称（必填）、独立简介（textarea，写入 `summary`）、所属分类（select）；新建保存后直接进入单元首页并聚焦正文。
4. **移动弹窗**：单元移动时选择目标分类；内部文档移动时选择目标知识单元（`领域 / 分类 / 单元`）。
5. **归类并发布弹窗**：选择目标知识单元并发布入树。
6. **历史版本弹窗 / 视图**：展示版本时间线并复用 `RevisionViewer` 预览与恢复。
7. **确认删除 & 快捷键说明弹窗**：删除含子文档节点时提示子树级联进入回收站；按 `?` 打开 7 项快捷键说明表。

### 4.4 全局快捷键与零图标约束
- **快捷键**：`⌘K`/`Ctrl+K`（搜索面板）、`Ctrl+.`/`⌘+.`（切侧栏/移动抽屉）、`?`（非输入态快捷键说明）、`Esc`（按 `Popover → 移动抽屉 → Modal → 搜索面板` 顺序关闭）、弹窗内 `⌘Enter`/`Ctrl+Enter` 提交。
- **零图标规则**：仅一级领域（Topbar、首页领域卡、面包屑、路径文字）显示 Emoji 图标；**分类、知识单元卡片、三栏左栏单元头、内部文档树（缩进 `16 + depth * 14` px，右置展开箭头与悬停 `+`）、下级文档卡片、反向链接、最近更新、搜索结果、草稿箱、归档、回收站均严格禁止渲染任何文档图标**（首页「收藏」仅保留实心收藏星标）。
- **空状态文案**：无分类领域 `"这个领域还没有分类"` + 新建按钮；无单元分类 `"这个分类还没有知识单元"` + 新建按钮；无简介 `"暂无简介"`；无子标题 TOC `"当前文档暂无子标题"`；搜索无结果 `"没有找到与「{q}」相关的内容"`；空草稿箱 `"暂无草稿"` + 新建按钮；空归档 `"归档列表为空"`；空回收站 `"回收站为空"`。
