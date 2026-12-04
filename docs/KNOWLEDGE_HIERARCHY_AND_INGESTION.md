# 个人知识库分级机制与知识入库规范

本文档说明 `Fei Wiki`（个人知识门户改版）在现行 Outline 数据模型之上建立的**四层知识分级机制**，以及面向**人工录入、AI Agent 自动化入库（如 `outline-manager` / MCP）与知识问答检索**的写入与维护规范。

---

## 一、现有知识库分级机制

当前实现**不新增任何数据库表或专属实体**，而是将 Outline 原有的 `Collection` 与 `Document` 父子树直接映射为四层知识结构（核心判定逻辑位于 `app/portal/utils/hierarchy.ts` 与 `app/portal/utils/reorder.ts`）：

### 1.1 四层结构映射表

| 层级 | 语义名称 | 底层存储实体 | 判定条件 | 界面呈现与职责 |
|---|---|---|---|---|
| **L1** | **知识领域（Domain）** | `Collection` | 顶层活跃文集（排除个人私有 `isPersonal`、已归档、已删除） | 顶栏导航标签 + 首页领域卡片；仅此层级允许设置 Emoji 图标（`Collection.icon`，默认回退 `📁`），领域简介存储在 `Collection.data` |
| **L2** | **分类（Category）** | 顶层 `Document`（`parentDocumentId === null`，`depth = 1`） | 在 `classifyCollectionRoots` 中满足 `children.length > 0 \|\| doc.isEmpty !== false` 的反向边界，即**有下级文档**或**正文为空（`isEmpty === true`）**；另含兜底虚拟分类 | 领域双栏浏览页左侧列表项；仅作分组容器，**没有独立正文阅读页** |
| **L3** | **知识单元（Knowledge Unit）** | 二级 `Document`（`depth = 2`，或虚拟分类下的平铺根文档） | 位于某个 L2 分类正下方（`parentDocumentId` 指向 L2 分类） | 领域浏览页 1–5 列卡片网格中的卡片；点击卡片进入三栏工作台并展示该单元首页正文 |
| **L4** | **单元内文档（Unit Doc）** | 三级及以下 `Document`（`depth >= 3`） | `parentDocumentId` 指向 L3 知识单元或其子孙文档 | 三栏阅读工作台左侧隔离树节点；仅展示在所属知识单元的目录树中，支持多级嵌套 |

除上述主干四层外，文档还存在三类**非活跃/待归类状态**：

- **游离草稿（Orphan Draft）**：`isDraft === true` 且未指定 `collectionId` 或 `parentDocumentId`，归属 `/drafts` 草稿箱，单栏写作，支持后续「归类并发布」。
- **已指定单元的草稿（Assigned Draft）**：`isDraft === true` 且已绑定 `collectionId` 与 `parentDocumentId`，可在当前界面直接点击「发布到单元」进入目标单元树。
- **已归档 / 回收站（Archived / Deleted）**：归属 `/archive` 或 `/trash`，在门户中仅作只读预览，Subbar `···` 菜单仅保留导出、恢复与删除/彻底删除。

### 1.2 核心判定、升格与展示规则

1. **虚拟「默认」分类收拢规则（FR-006）**
   - 当某领域下存在历史遗留的**顶层平铺文档**（`parentDocumentId === null`、无任何子文档 `children.length === 0`，且正文非空 `doc.isEmpty === false`）时，`classifyCollectionRoots` 会将它们自动聚合到一个前端合成的虚拟分类 **`默认`**（ID 为 `__virtual_default__`）中，确保领域浏览页统一以「分类 → 知识单元卡片」呈现。
   - **升格规则（`promoteVirtualDefaultCategory`）**：当用户在虚拟「默认」分类下新建首个知识单元时，系统会自动创建一个真实持久化的顶层文档（`title: "默认"`、空正文），并将新建知识单元以及同领域下其余平铺根文档一并 `documents.move` 迁入该真实「默认」分类下；若目标领域已存在名为「默认」的真实顶层分类，则直接复用。

2. **独立简介（`Document.summary`）读取规则**
   - **L3 知识单元卡片**：卡片上的描述文本**只读取 `Document.summary`**（最大 `DocumentValidation.maxSummaryLength = 1000` 字符），不截取单元首页正文作为卡片摘要；未填写 `summary` 时显示 `暂无简介`。
   - **L2 分类描述（`getCategoryDescription`）**：优先读取 `Document.summary`；若 `summary` 为空且分类下带有历史非空正文（`isEmpty === false && data`），则兼容截取正文前 280 字符纯文本作为展示说明。

3. **分类访问重定向（FR-014）**
   - `resolveDocumentRoute` 与 `PortalDocumentScene` 会拦截任何指向 L2 分类文档（`tier.kind === "category"`，未归档且未删除）的直接访问请求，并自动 `history.replace` 重定向到 `/collection/:collectionSlug?category=:categoryId`，防止把目录容器当作普通文章打开。

4. **三栏阅读边界与底部上下文联动**
   - **左栏树隔离**：进入任何 L3 知识单元首页或 L4 单元内文档时，左侧栏仅展示**当前知识单元的内部文档树**（零文档图标、右侧折叠箭头、同级拖拽排序）以及底部的同分类切换列表，不再显示全库树或跨领域混合树。
   - **底部三件套（`PortalDocFooter`）**：按需自动渲染直属下级文档卡片、反向引用（`Backlinks`，自动过滤纯分类容器节点）、以及按当前知识单元内部树深度优先先序遍历（`flattenUnitDFS`）生成的「上一篇 / 下一篇」导航。

---

## 二、知识入库与维护规范

无论是人工整理，还是通过外部知识入库管线、脚本、`outline-manager` / MCP 写入知识（尤其是需要支撑后续**知识问答检索**与门户清晰展示的内容），均应遵守以下规则：

### Rule 1：严禁直接入库顶层正文，必须落入 L3 知识单元或 L4 单元子文档

- **必须遵守**：正文知识文档不能直接创建为 `collection` 下的顶层文档（`parentDocumentId: null`）。顶层位置专属于 **L2 分类**。
- **正确落位**：
  - 按主题先确定 **L1 知识领域**（如 `工程架构`、`产品研究`、`AI 笔记`）；
  - 再确定其下的 **L2 分类**（如 `后端基础设施`）；
  - 最后将一篇完整独立的知识主题创建为该分类下的 **L3 知识单元首页**，或挂入已有知识单元作为 **L4 子文档**。
- **原因**：直接把正文放在顶层且不挂子文档，会被判定为遗留平铺文档并被收进「默认」虚拟分类，破坏知识分类结构，且在知识问答按「领域 / 分类 / 单元」溯源时丢失主题上下文。

### Rule 2：L2 分类保持为纯净容器（空正文 + `summary` 写定位说明）

- **必须遵守**：创建 L2 分类文档时，正文（`text` / ProseMirror 内容）保持为空，仅填写简洁 `title`，若需说明分类范围则写入 `summary`。
- **禁止行为**：不要把长篇综述或具体知识正文写进 L2 分类文档。L2 文档的 `children.length === 0 && isEmpty === false` 会被识别为平铺单元而不是分类；即使带有子文档，L2 分类在门户中也会被自动重定向到领域浏览页，读者无法以阅读页打开其正文。

### Rule 3：必须两步写入独立简介 `summary`（专供卡片展示与问答摘要过滤）

- **接口约束**：当前后端契约在 `POST /api/documents.create` 上**不接收 `summary`**；独立简介通过 `POST /api/documents.update` 写入和更新，上限 **1000 字符**，传 `null` 或 `""` 表示清空。
- **入库要求**：
  - 所有新建或导入的 **L3 知识单元**，应在创建后立即调用 `documents.update` 写入 `summary`。
  - `summary` 应包含该知识单元的核心范围、适用边界与高区分度关键词（建议 1～3 句话、50～200 字），避免与正文第一段机械重复或留空。
  - 更新 `title`、`text` 时如不修改简介，不要传 `summary` 字段（传 `undefined` 会自动保留原简介）。

### Rule 4：图标收敛规范（仅领域层用 Emoji，文档树零图标）

- **L1 领域**：`Collection.icon` 统一使用单个标准 Emoji（如 `🧭`、`⚙️`、`📚`）。门户通过 `determineIconType` 校验非 Emoji（如 SVG 图标名或自定义图标 UUID）并在 UI 上统一回退为 `📁`。
- **L2–L4 文档**：入库时**不要设置 `document.icon` 或 `color`**，门户界面与目录树已统一去除文档图标。

### Rule 5：草稿与正式发布流转规范

- 尚未成文、待补全或待人工审核的知识：以 `publish: false` 入库（归入草稿箱）；若已知目标主题，可预先绑定 `collectionId` 与 `parentDocumentId`（指向目标 L3 知识单元），审阅后再发布。
- 已完成加工且结构合规的知识：使用 `publish: true` 直接落入目标 L3 知识单元，或通过 `documents.move` 绑定目标父文档后再调用 `documents.update({ publish: true })`。
- 已归档（`isArchived`）或回收站（`isDeleted`）的文档属于只读态，不能直接调用 `documents.update` 修改内容或属性（服务端策略返回 `403`），需先执行恢复（`documents.restore`）。

### Rule 6：面向目录导航与知识问答的结构化写作规范

1. **标题与正文标题层级分离**：文档标题写在 `title` 字段中，正文内容**不要再重复写一级 `# 标题`**；正文章节从 `##`（H2）与 `###`（H3）开始，以驱动右侧 ScrollSpy 本页目录及 `#` 锚点定位。
2. **大文档拆分原则（L3 总览 + L4 专题）**：同一知识主题下内容较长、包含多个独立子问题时，不要把所有内容堆在同一篇长文档内；应将 L3 作为概述/索引页，按子主题拆分为多个 L4 单元内子文档，既提升左侧栏导读效率，也显著提高知识问答（RAG）分段检索的信噪比。
3. **跨文档优先使用 Outline 原生内部链接**：正文引用库内其他知识点时，插入对应文档的原生内部链接（如 `/doc/<slug>`），系统会自动建立反向关联并在底部「被引用」卡片区呈现，避免只写纯文本路径或死链接。

### Rule 7：保留名称与禁止事项

- 避免在 L1 领域顶层手动创建标题为 **`默认`** 且带有正文内容的文档；该名称保留给虚拟「默认」分类自动升格使用。
- 禁止依赖旧版无分类平铺结构作为新知识的标准形态；新增知识应显式落位到「L1 领域 → L2 分类 → L3 知识单元（→ L4 子文档）」。

---

## 三、Agent / 自动化入库标准流程（参考）

自动化工具在写入新知识时，建议固定按以下顺序执行：

```text
1. 查询现有结构：collections.list + collections.documents
   └─ 匹配或新建 L1 Collection（仅填 name、icon Emoji、可选 data 描述）
2. 定位或新建 L2 分类（parentDocumentId: null, publish: true, text: ""）
   └─ 若需分类说明，追加 documents.update({ id: categoryId, summary: "..." })
3. 在 L2 分类下新建 L3 知识单元首页（parentDocumentId: categoryId, publish: true）
   └─ 紧接调用 documents.update({ id: unitId, summary: "简洁主题与关键词概括" })
4. 若主题包含多个子篇：在 L3 单元下新建 L4 子文档（parentDocumentId: unitId, publish: true）
   └─ 正文章节使用 ## / ###，相关知识互相添加内部链接
```

---

## 四、入库自检清单

- [ ] 新知识是否已有明确的 `L1 领域 → L2 分类 → L3 知识单元` 三级归属（无新增顶层孤立文档）？
- [ ] L2 分类文档正文是否为空，说明是否写入 `summary`？
- [ ] L3 知识单元是否已通过 `documents.update` 填写 ≤ 1000 字符的独立 `summary`？
- [ ] L1 领域是否使用单个 Emoji 图标，且 L2–L4 未附带冗余文档图标？
- [ ] 正文是否省略重复 H1、仅使用 `##`/`###` 组织结构，且跨文档引用均使用原生链接？
