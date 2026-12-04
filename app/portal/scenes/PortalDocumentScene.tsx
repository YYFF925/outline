import { observer } from "mobx-react";
import * as React from "react";
import { mergeRefs } from "react-merge-refs";
import type { StaticContext } from "react-router";
import type { RouteComponentProps } from "react-router-dom";
import { toast } from "sonner";
import styled from "styled-components";
import CodeWordBreak from "@shared/editor/extensions/CodeWordBreak";
import { richExtensions } from "@shared/editor/nodes";
import { ExportContentType, UserPreference } from "@shared/types";
import { ProsemirrorDataHelper } from "@shared/utils/ProsemirrorDataHelper";
import { ProsemirrorHelper } from "@shared/utils/ProsemirrorHelper";
import { getLangFor } from "@shared/utils/language";
import type Collection from "~/models/Collection";
import type Document from "~/models/Document";
import type Revision from "~/models/Revision";
import DataLoader from "~/scenes/Document/components/DataLoader";
import MultiplayerEditor from "~/scenes/Document/components/AsyncMultiplayerEditor";
import { useDocumentSave } from "~/scenes/Document/hooks/useDocumentSave";
import ContentEditable, { type RefHandle } from "~/components/ContentEditable";
import { useDocumentContext } from "~/components/DocumentContext";
import Editor from "~/components/Editor";
import PageTitle from "~/components/PageTitle";
import PlaceholderDocument from "~/components/PlaceholderDocument";
import type { Editor as SharedEditor } from "~/editor";
import { withUIExtensions } from "~/editor/extensions";
import useStores from "~/hooks/useStores";
import type { Properties } from "~/types";
import history from "~/utils/history";
import {
  archivePath,
  draftsPath,
  homePath,
  trashPath,
} from "~/utils/routeHelpers";
import { decodeURIComponentSafe } from "~/utils/urls";
import { usePortalShell } from "../PortalContext";
import {
  PortalDropdownMenu,
  type PortalMenuItem,
} from "../components/PortalContextMenus";
import { PortalDocFooter } from "../components/PortalDocFooter";
import { DotsIcon, StarIcon, TocIcon } from "../components/PortalIcons";
import {
  SubbarActionButton,
  SubbarIconButton,
  type BreadcrumbPart,
} from "../components/PortalSubbar";
import { PortalTableOfContents } from "../components/PortalTableOfContents";
import { PortalUnitSidebar } from "../components/PortalUnitSidebar";
import { ConfirmDeleteModal } from "../modals/ConfirmDeleteModal";
import { HistoryModal } from "../modals/HistoryModal";
import { MoveTargetModal } from "../modals/MoveTargetModal";
import { PublishDraftModal } from "../modals/PublishDraftModal";
import { UnitFormModal } from "../modals/UnitFormModal";
import {
  classifyCollectionRoots,
  collectionCategoryPath,
  getPortalDomainIcon,
  resolveDocumentRoute,
  resolveDocumentTier,
} from "../utils/hierarchy";
import { formatPortalRelativeTime } from "../utils/tree";

type Params = {
  documentSlug: string;
  revisionId?: string;
};

type LocationState = {
  title?: string;
  restore?: boolean;
  revisionId?: string;
  focusBody?: boolean;
};

type PortalDocumentSceneProps = RouteComponentProps<
  Params,
  StaticContext,
  LocationState
>;

const extensions = [CodeWordBreak, ...withUIExtensions(richExtensions)];

/**
 * Unified Document entry scene (`/doc/:documentSlug`, `/edit`, `/history`)
 * providing:
 * - FR-014 automatic redirect when target is a depth-1 Category
 * - Single-column draft stage for orphan/pre-assigned drafts
 * - Full 3-column Knowledge Unit reading & seamless editing workbench
 *
 * @param props React Router route props.
 * @returns PortalDocumentScene component.
 */
export const PortalDocumentScene = observer(function PortalDocumentScene(
  props: PortalDocumentSceneProps
) {
  const { documentSlug, revisionId } = props.match.params;
  const urlParts = documentSlug ? documentSlug.split("-") : [];
  const urlId = urlParts.length > 0 ? urlParts[urlParts.length - 1] : undefined;

  return (
    <DataLoader
      key={urlId}
      match={props.match}
      history={props.history}
      location={props.location}
    >
      {(loaderProps) => (
        <PortalDocumentStage
          {...loaderProps}
          location={props.location}
          routeRevisionId={revisionId}
        />
      )}
    </DataLoader>
  );
});

interface StageProps {
  document: Document;
  revision: Revision | undefined;
  abilities: Record<string, boolean>;
  readOnly: boolean;
  onCreateLink: (
    params: Properties<Document>,
    nested?: boolean
  ) => Promise<string>;
  location: PortalDocumentSceneProps["location"];
  routeRevisionId?: string;
}

const PortalDocumentStage = observer(function PortalDocumentStage({
  document,
  revision,
  abilities,
  onCreateLink,
  location,
  routeRevisionId,
}: StageProps) {
  const { collections, documents, auth, ui } = useStores();
  const portal = usePortalShell();
  const documentContext = useDocumentContext();
  const editorRef = React.useRef<SharedEditor>(null);
  const titleRef = React.useRef<RefHandle>(null);
  const [articleEl, setArticleEl] = React.useState<HTMLElement | null>(null);
  const [publishModalOpen, setPublishModalOpen] = React.useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = React.useState(false);
  const [editUnitOpen, setEditUnitOpen] = React.useState(false);
  const [moveModalOpen, setMoveModalOpen] = React.useState(false);
  const [historyModalOpen, setHistoryModalOpen] = React.useState(() =>
    Boolean(routeRevisionId || location.pathname.endsWith("/history"))
  );
  const [saveBadgeState, setSaveBadgeState] = React.useState<
    "idle" | "saving" | "saved"
  >("idle");
  const prevSavingRef = React.useRef(false);

  const effectiveReadOnly =
    !abilities.update ||
    document.isArchived ||
    document.isDeleted ||
    !!revision;

  const {
    isUploading,
    isSaving,
    onSave,
    handleChangeTitle,
    onFileUploadStart,
    onFileUploadStop,
  } = useDocumentSave({
    document,
    editorRef,
    readOnly: effectiveReadOnly,
  });

  const hasUnsyncedChanges = documentContext.hasUnsyncedChanges;

  const handleHistoryOpenChange = React.useCallback(
    (open: boolean) => {
      setHistoryModalOpen(open);
      if (
        !open &&
        (routeRevisionId || revision || location.pathname.includes("/history"))
      ) {
        history.replace(document.path);
      }
    },
    [document.path, location.pathname, revision, routeRevisionId]
  );

  // Open history modal if navigated directly via /history/:revisionId?.
  React.useEffect(() => {
    if (routeRevisionId || location.pathname.endsWith("/history")) {
      setHistoryModalOpen(true);
    }
  }, [location.pathname, routeRevisionId]);

  // Paginate collection documents so category/flat-unit classification is accurate.
  const collectionId = document.collectionId;
  React.useEffect(() => {
    if (!collectionId) {
      return;
    }

    let active = true;
    const loadCollectionDocs = async () => {
      let offset = 0;
      const limit = 100;
      while (active) {
        const page = await documents.fetchPage({
          collectionId,
          limit,
          offset,
        });
        if (page.length < limit) {
          break;
        }
        offset += limit;
      }
    };
    void loadCollectionDocs();
    return () => {
      active = false;
    };
  }, [collectionId, documents]);

  // Track saving -> saved -> fade-out lifecycle in Subbar.
  React.useEffect(() => {
    const busy = isSaving || isUploading || hasUnsyncedChanges;
    if (busy) {
      prevSavingRef.current = true;
      setSaveBadgeState("saving");
      return undefined;
    }

    if (prevSavingRef.current) {
      prevSavingRef.current = false;
      setSaveBadgeState("saved");
      const timer = window.setTimeout(() => {
        setSaveBadgeState("idle");
      }, 1800);
      return () => window.clearTimeout(timer);
    }

    return undefined;
  }, [hasUnsyncedChanges, isSaving, isUploading]);

  const docsById = React.useMemo(() => {
    const map = new Map<string, Document>();
    for (const doc of documents.all) {
      map.set(doc.id, doc);
    }
    return map;
  }, [documents.all]);

  const collection = document.collectionId
    ? collections.get(document.collectionId)
    : undefined;

  const tier = React.useMemo(
    () => resolveDocumentTier(document, collection, docsById),
    [collection, docsById, document]
  );

  // FR-014: Redirect depth-1 Category documents to the Domain Browse view.
  React.useEffect(() => {
    if (
      tier.kind === "category" &&
      !document.isArchived &&
      !document.isDeleted
    ) {
      history.replace(collectionCategoryPath(tier.collection, document.id));
    }
  }, [document.id, document.isArchived, document.isDeleted, tier]);

  // Sync active Domain highlight, Subbar auto-hide scroll ref, and context command.
  React.useEffect(() => {
    portal.setActiveDomainId(document.collectionId ?? null);
    portal.setArticleScrollElement(articleEl);
    portal.setSubbarAutoHideDocKey(document.id);

    if (tier.kind === "unit-home" || tier.kind === "unit-doc") {
      const targetUnitId = tier.unitRoot.id;
      const targetCollectionId = tier.collection.id;
      const defaultFullWidth = Boolean(
        auth.user?.getPreference(UserPreference.FullWidthDocuments, false)
      );
      portal.setPaletteContextCommand({
        id: "cmd-new-doc-in-unit",
        label: `在「${tier.unitRoot.title}」中新建文档`,
        onRun: () => {
          void documents
            .create(
              {
                title: "",
                collectionId: targetCollectionId,
                parentDocumentId: targetUnitId,
                data: ProsemirrorDataHelper.getEmpty(),
                fullWidth: defaultFullWidth,
              },
              { publish: true }
            )
            .then(async (created) => {
              await tier.collection.fetchDocuments({ force: true });
              history.push(created.path);
            });
        },
      });
    } else {
      portal.setPaletteContextCommand(null);
    }

    return () => {
      portal.setSubbarAutoHideDocKey(null);
      portal.setPaletteContextCommand(null);
    };
  }, [
    articleEl,
    auth.user,
    document.collectionId,
    document.id,
    documents,
    portal,
    tier,
  ]);

  // Reset scrollTop only when switching to a different document.
  React.useEffect(() => {
    if (articleEl) {
      articleEl.scrollTop = 0;
    }
  }, [articleEl, document.id]);

  // Focus body on newly created units or title on blank documents/drafts.
  React.useEffect(() => {
    if (location.state?.focusBody) {
      const timer = window.setTimeout(() => {
        editorRef.current?.focusAtStart();
      }, 60);
      return () => window.clearTimeout(timer);
    }

    if (!document.title && !effectiveReadOnly) {
      const timer = window.setTimeout(() => {
        titleRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(timer);
    }

    return undefined;
  }, [
    document.id,
    document.title,
    effectiveReadOnly,
    location.state?.focusBody,
  ]);

  const navigateAfterRemoval = React.useCallback(() => {
    if (document.isDraft) {
      history.push(draftsPath());
      return;
    }

    if (tier.kind === "unit-home") {
      history.push(collectionCategoryPath(tier.collection, tier.category.id));
      return;
    }

    if (tier.kind === "unit-doc" && document.parentDocumentId) {
      const parentDoc = documents.get(document.parentDocumentId);
      if (parentDoc) {
        history.push(parentDoc.path);
        return;
      }
      history.push(tier.unitRoot.url);
      return;
    }

    if (collection) {
      history.push(collection.path);
      return;
    }

    history.push(homePath());
  }, [
    collection,
    document.isDraft,
    document.parentDocumentId,
    documents,
    tier,
  ]);

  const handlePublishAssignedDraft = React.useCallback(async () => {
    if (!document.collectionId || !document.parentDocumentId) {
      setPublishModalOpen(true);
      return;
    }

    const editorDoc = editorRef.current?.view.state.doc;
    if (
      document.title.trim() === "" &&
      (!editorDoc || ProsemirrorHelper.isEmpty(editorDoc))
    ) {
      toast.error("请先填写标题或正文再发布");
      return;
    }

    try {
      if (editorDoc) {
        document.data = editorDoc.toJSON();
        document.tasks = ProsemirrorHelper.getTasksSummary(editorDoc);
      }

      const saved = await document.save(undefined, { publish: true });
      const targetCollection = saved.collectionId
        ? collections.get(saved.collectionId)
        : collection;
      await targetCollection?.fetchDocuments({ force: true });
      toast.success("已发布到单元");
      history.push(resolveDocumentRoute(saved, targetCollection, docsById));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "发布失败");
    }
  }, [collection, collections, docsById, document]);

  const handleToggleStar = React.useCallback(async () => {
    try {
      if (document.isStarred) {
        await document.unstar();
      } else {
        await document.star();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "收藏操作失败");
    }
  }, [document]);

  const handleToggleFullWidth = React.useCallback(async () => {
    try {
      await document.save({ fullWidth: !document.fullWidth });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "切换宽度失败");
    }
  }, [document]);

  const handleDuplicate = React.useCallback(async () => {
    try {
      const copies = await documents.duplicate(document, {
        recursive: true,
        publish: !document.isDraft,
      });
      await collection?.fetchDocuments({ force: true });
      toast.success("已创建副本");
      if (copies[0]) {
        history.push(copies[0].path);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "创建副本失败");
    }
  }, [collection, document, documents]);

  const handleExportMarkdown = React.useCallback(async () => {
    try {
      await document.download({
        contentType: ExportContentType.Markdown,
        includeChildDocuments: false,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "导出失败");
    }
  }, [document]);

  const handleArchive = React.useCallback(async () => {
    try {
      await document.archive();
      await collection?.fetchDocuments({ force: true });
      toast.success("已归档");
      navigateAfterRemoval();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "归档失败");
    }
  }, [collection, document, navigateAfterRemoval]);

  const handleRestore = React.useCallback(async () => {
    const targetCol =
      (document.collectionId
        ? collections.get(document.collectionId)
        : undefined) ?? collections.allActive[0];

    if (!targetCol) {
      toast.error("未找到可恢复的位置");
      return;
    }

    try {
      await document.restore({ collectionId: targetCol.id });
      await targetCol.fetchDocuments({ force: true });
      toast.success("已恢复");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "恢复失败");
    }
  }, [collections, document]);

  const handleConfirmDelete = React.useCallback(async () => {
    try {
      if (document.isDeleted) {
        await documents.delete(document, { permanent: true });
        toast.success("已彻底删除");
        history.push(trashPath());
        return;
      }

      if (document.isArchived) {
        await document.delete();
        toast.success("已移入回收站");
        history.push(archivePath());
        return;
      }

      await document.delete();
      await collection?.fetchDocuments({ force: true });
      toast.success("已移入回收站");
      navigateAfterRemoval();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    }
  }, [collection, document, documents, navigateAfterRemoval]);

  const navigateToDomainDefault = React.useCallback(
    (col: Collection) => {
      const roots = col.sortedDocuments ?? col.documents ?? [];
      const firstCat = classifyCollectionRoots(roots, docsById).categories[0];
      history.push(
        firstCat
          ? collectionCategoryPath(col, firstCat.id)
          : `${col.path}?category=`
      );
    },
    [docsById]
  );

  const breadcrumbs: BreadcrumbPart[] = React.useMemo(() => {
    if (document.isDraft) {
      const base: BreadcrumbPart[] = [
        { id: "home", label: "首页", onClick: () => history.push(homePath()) },
        {
          id: "drafts",
          label: "草稿箱",
          onClick: () => history.push(draftsPath()),
        },
      ];

      if (tier.kind === "assigned-draft" && tier.unitRoot) {
        base.push({
          id: tier.collection.id,
          label: tier.collection.name,
          icon: getPortalDomainIcon(tier.collection.icon),
          onClick: () => navigateToDomainDefault(tier.collection),
        });
        base.push({
          id: tier.unitRoot.id,
          label: tier.unitRoot.title,
          onClick: () => history.push(tier.unitRoot!.url),
        });
      } else {
        base.push({ id: "unassigned", label: "未归类草稿" });
      }
      return base;
    }

    if (tier.kind === "unit-home" || tier.kind === "unit-doc") {
      const list: BreadcrumbPart[] = [
        { id: "home", label: "首页", onClick: () => history.push(homePath()) },
        {
          id: tier.collection.id,
          label: tier.collection.name,
          icon: getPortalDomainIcon(tier.collection.icon),
          onClick: () => navigateToDomainDefault(tier.collection),
        },
        {
          id: tier.category.id,
          label: tier.category.title,
          onClick: () =>
            history.push(
              collectionCategoryPath(tier.collection, tier.category.id)
            ),
        },
        {
          id: tier.unitRoot.id,
          label: documents.get(tier.unitRoot.id)?.title || tier.unitRoot.title,
          onClick: () =>
            history.push(
              documents.get(tier.unitRoot.id)?.path ?? tier.unitRoot.url
            ),
        },
      ];

      for (const anc of tier.ancestors) {
        list.push({
          id: anc.id,
          label: documents.get(anc.id)?.title || anc.title,
          onClick: () => history.push(documents.get(anc.id)?.path ?? anc.url),
        });
      }

      if (tier.kind === "unit-doc") {
        list.push({
          id: document.id,
          label: document.title || "未命名文档",
        });
      }
      return list;
    }

    const base: BreadcrumbPart[] = [
      { id: "home", label: "首页", onClick: () => history.push(homePath()) },
    ];
    if (collection) {
      base.push({
        id: collection.id,
        label: collection.name,
        icon: getPortalDomainIcon(collection.icon),
        onClick: () => navigateToDomainDefault(collection),
      });
    }
    base.push({ id: document.id, label: document.title || "未命名文档" });
    return base;
  }, [
    collection,
    document.id,
    document.isDraft,
    document.title,
    documents,
    navigateToDomainDefault,
    tier,
  ]);

  const tocVisible = ui.tocVisible !== false;

  const menuItems: PortalMenuItem[] = React.useMemo(() => {
    if (document.isDraft) {
      return [
        {
          id: "full-width",
          label: "全宽显示",
          checked: document.fullWidth,
          onSelect: () => {
            void handleToggleFullWidth();
          },
        },
        {
          id: "publish-assign",
          label: "归类并发布…",
          onSelect: () => setPublishModalOpen(true),
        },
        {
          id: "export-md",
          label: "导出 Markdown",
          onSelect: () => {
            void handleExportMarkdown();
          },
        },
        { id: "sep-draft", type: "separator" },
        {
          id: "delete-draft",
          label: "删除草稿",
          danger: true,
          onSelect: () => setDeleteModalOpen(true),
        },
      ];
    }

    if (document.isArchived || document.isDeleted) {
      return [
        {
          id: "export-md",
          label: "导出 Markdown",
          onSelect: () => {
            void handleExportMarkdown();
          },
        },
        { id: "sep-inactive", type: "separator" },
        {
          id: "restore",
          label: "恢复",
          onSelect: () => {
            void handleRestore();
          },
        },
        {
          id: "delete",
          label: document.isDeleted ? "彻底删除" : "删除",
          danger: true,
          onSelect: () => setDeleteModalOpen(true),
        },
      ];
    }

    const items: PortalMenuItem[] = [];
    if (tier.kind === "unit-home") {
      items.push({
        id: "edit-unit-meta",
        label: "编辑名称与简介",
        onSelect: () => setEditUnitOpen(true),
      });
    }

    items.push(
      {
        id: "full-width",
        label: "全宽显示",
        checked: document.fullWidth,
        onSelect: () => {
          void handleToggleFullWidth();
        },
      },
      {
        id: "history",
        label: "历史版本",
        onSelect: () => setHistoryModalOpen(true),
      },
      { id: "sep-unit-1", type: "separator" },
      {
        id: "move",
        label: "移动到…",
        onSelect: () => setMoveModalOpen(true),
      },
      {
        id: "duplicate",
        label: "创建副本",
        onSelect: () => {
          void handleDuplicate();
        },
      },
      {
        id: "export-md",
        label: "导出 Markdown",
        onSelect: () => {
          void handleExportMarkdown();
        },
      },
      {
        id: "print",
        label: "打印",
        onSelect: () => window.setTimeout(() => window.print(), 0),
      },
      { id: "sep-unit-2", type: "separator" },
      {
        id: "archive",
        label: "归档",
        onSelect: () => {
          void handleArchive();
        },
      },
      {
        id: "delete",
        label: "删除",
        danger: true,
        onSelect: () => setDeleteModalOpen(true),
      }
    );
    return items;
  }, [
    document.fullWidth,
    document.isArchived,
    document.isDeleted,
    document.isDraft,
    handleArchive,
    handleDuplicate,
    handleExportMarkdown,
    handleRestore,
    handleToggleFullWidth,
    tier.kind,
  ]);

  const showUnitSidebar =
    !document.isDraft &&
    (tier.kind === "unit-home" || tier.kind === "unit-doc");

  const handleToggleUnitSidebar = React.useCallback(() => {
    if (window.innerWidth < 768) {
      portal.toggleMobileDrawer();
      return;
    }

    ui.toggleCollapsedSidebar();
  }, [portal, ui]);

  React.useEffect(() => {
    const saveText =
      saveBadgeState === "saving"
        ? "保存中…"
        : saveBadgeState === "saved"
          ? "已保存"
          : "";

    const hasUnitAssignment = Boolean(
      document.collectionId && document.parentDocumentId
    );

    portal.setSubbarConfig({
      visible: true,
      breadcrumbs,
      showSidebarToggle: showUnitSidebar,
      sidebarToggleMobileOnly: false,
      onToggleSidebar: showUnitSidebar ? handleToggleUnitSidebar : undefined,
      rightSlot: (
        <RightControls>
          <SaveStatus $visible={saveBadgeState !== "idle"}>
            {saveText}
          </SaveStatus>

          {document.isDraft ? (
            <SubbarActionButton
              type="button"
              $primary
              onClick={() => {
                if (hasUnitAssignment) {
                  void handlePublishAssignedDraft();
                } else {
                  setPublishModalOpen(true);
                }
              }}
            >
              {hasUnitAssignment ? "发布到单元" : "归类并发布"}
            </SubbarActionButton>
          ) : !document.isArchived && !document.isDeleted ? (
            <SubbarIconButton
              type="button"
              title={document.isStarred ? "取消收藏" : "收藏"}
              aria-label="收藏"
              onClick={() => void handleToggleStar()}
            >
              <StarIcon filled={document.isStarred} />
            </SubbarIconButton>
          ) : null}

          <TocToggleButton
            type="button"
            $active={tocVisible}
            title="本页目录"
            aria-label="切换本页目录"
            onClick={() => ui.set({ tocVisible: !tocVisible })}
          >
            <TocIcon />
          </TocToggleButton>

          <PortalDropdownMenu
            items={menuItems}
            trigger={
              <SubbarIconButton type="button" aria-label="更多操作">
                <DotsIcon />
              </SubbarIconButton>
            }
          />
        </RightControls>
      ),
    });
  }, [
    breadcrumbs,
    document.collectionId,
    document.isArchived,
    document.isDeleted,
    document.isDraft,
    document.isStarred,
    document.parentDocumentId,
    handlePublishAssignedDraft,
    handleToggleStar,
    handleToggleUnitSidebar,
    menuItems,
    portal,
    saveBadgeState,
    showUnitSidebar,
    tocVisible,
    ui,
  ]);

  const handleTitleEnter = React.useCallback((insertParagraph?: boolean) => {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }

    if (insertParagraph) {
      const { view } = editor;
      view.dispatch(
        view.state.tr.insert(0, view.state.schema.nodes.paragraph.create())
      );
    }
    editor.focusAtStart();
  }, []);

  const handleTitleBlur = React.useCallback(() => {
    window.setTimeout(() => {
      void onSave({ autosave: true });
    }, 250);
  }, [onSave]);

  const handleEditorRef = React.useCallback(
    (editor: SharedEditor | null) => {
      if (editor) {
        documentContext.setEditor(editor);
      }
    },
    [documentContext]
  );

  const handleInit = React.useCallback(
    () => documentContext.setEditorInitialized(true),
    [documentContext]
  );

  const handleDestroy = React.useCallback(
    () => documentContext.setEditorInitialized(false),
    [documentContext]
  );

  const multiplayer = !document.isArchived && !document.isDeleted && !revision;
  const EditorComponent = multiplayer ? MultiplayerEditor : Editor;

  const assignedHint =
    tier.kind === "assigned-draft" && tier.unitRoot
      ? ` · 归属：${tier.collection.name} / ${tier.unitRoot.title}`
      : " · 暂未归类，可随时点击右上角「归类并发布」";

  const currentNavChildren = React.useMemo(() => {
    if (tier.kind !== "unit-home" && tier.kind !== "unit-doc") {
      return [];
    }

    const findChildren = (
      nodes: typeof tier.unitRoot.children
    ): typeof tier.unitRoot.children => {
      for (const n of nodes) {
        if (n.id === document.id) {
          return n.children ?? [];
        }
        const nested = findChildren(n.children ?? []);
        if (nested.length > 0) {
          return nested;
        }
      }
      return [];
    };

    if (tier.kind === "unit-home") {
      return tier.unitRoot.children ?? [];
    }

    return findChildren(tier.unitRoot.children ?? []);
  }, [document.id, tier]);

  const domainCategories = React.useMemo(() => {
    if (!collection) {
      return [];
    }

    const roots = collection.sortedDocuments ?? collection.documents ?? [];
    return classifyCollectionRoots(roots, docsById).categories;
  }, [collection, docsById]);

  if (tier.kind === "category" && !document.isArchived && !document.isDeleted) {
    return null;
  }

  return (
    <StageShell>
      <PageTitle title={document.displayTitle} />
      {showUnitSidebar &&
        (tier.kind === "unit-home" || tier.kind === "unit-doc") && (
          <PortalUnitSidebar
            collection={tier.collection}
            category={tier.category}
            unitRoot={tier.unitRoot}
            activeDocId={document.id}
            siblings={tier.siblings}
          />
        )}

      <ArticleContainer id="article" ref={setArticleEl}>
        <DocWrap $fullWidth={document.fullWidth}>
          <TitleEditable
            ref={titleRef}
            value={document.title}
            readOnly={effectiveReadOnly}
            placeholder="无标题"
            onChange={handleChangeTitle}
            onBlur={handleTitleBlur}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleTitleEnter(true);
              }
            }}
          />

          <MetaLine>
            {document.isDraft && <DraftBadge>草稿</DraftBadge>}
            <span>更新于 {formatPortalRelativeTime(document.updatedAt)}</span>
            {document.isDraft && <span>{assignedHint}</span>}
          </MetaLine>

          <ProseWrap className="portal-doc-prose">
            <React.Suspense fallback={<PlaceholderDocument />}>
              <EditorComponent
                id={document.id}
                ref={mergeRefs([editorRef, handleEditorRef])}
                defaultValue={document.data}
                lang={getLangFor(document.language)}
                placeholder="输入 '/' 插入块或命令，直接开始写作…"
                scrollTo={decodeURIComponentSafe(location.hash)}
                readOnly={effectiveReadOnly}
                canUpdate={abilities.update}
                userId={auth.user?.id}
                extensions={extensions}
                onCreateLink={onCreateLink}
                onFileUploadStart={onFileUploadStart}
                onFileUploadStop={onFileUploadStop}
                onInit={handleInit}
                onDestroy={handleDestroy}
                onChange={documentContext.updateState}
              />
            </React.Suspense>
          </ProseWrap>

          {!document.isDraft &&
            (tier.kind === "unit-home" || tier.kind === "unit-doc") && (
              <PortalDocFooter
                document={document}
                unitRoot={tier.unitRoot}
                childNodes={currentNavChildren}
              />
            )}
        </DocWrap>
      </ArticleContainer>

      <PortalTableOfContents
        visible={tocVisible}
        scrollElement={articleEl}
        docId={document.id}
      />

      <PublishDraftModal
        open={publishModalOpen}
        onOpenChange={setPublishModalOpen}
        document={document}
        onPublished={(published) => {
          const col = published.collectionId
            ? collections.get(published.collectionId)
            : undefined;
          history.push(resolveDocumentRoute(published, col, docsById));
        }}
      />

      {collection && (
        <UnitFormModal
          open={editUnitOpen}
          onOpenChange={setEditUnitOpen}
          collectionId={collection.id}
          categories={domainCategories}
          defaultCategoryId={
            tier.kind === "unit-home" ? tier.category.id : undefined
          }
          unitDoc={document}
        />
      )}

      <MoveTargetModal
        open={moveModalOpen}
        onOpenChange={setMoveModalOpen}
        document={document}
        mode={tier.kind === "unit-home" ? "unit-to-category" : "doc-to-unit"}
      />

      <HistoryModal
        open={historyModalOpen}
        onOpenChange={handleHistoryOpenChange}
        document={document}
        initialRevisionId={routeRevisionId}
        onRestored={() => history.replace(document.path)}
      />

      <ConfirmDeleteModal
        open={deleteModalOpen}
        onOpenChange={setDeleteModalOpen}
        title={document.isDeleted ? "彻底删除" : "删除文档"}
        confirmLabel={document.isDeleted ? "彻底删除" : "确认删除"}
        description={
          document.isDeleted
            ? "确定永久删除此文档吗？此操作无法撤销。"
            : document.children.length > 0
              ? "其下级文档会一并移入回收站，30 天内可恢复。"
              : "文档会移入回收站，30 天内可恢复。"
        }
        onConfirm={handleConfirmDelete}
      />
    </StageShell>
  );
});

const StageShell = styled.div`
  flex: 1;
  display: flex;
  min-width: 0;
  min-height: 0;
  background: var(--content);
`;

const ArticleContainer = styled.div`
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  background: var(--content);
`;

const DocWrap = styled.div<{ $fullWidth: boolean }>`
  max-width: ${({ $fullWidth }) => ($fullWidth ? "none" : "46em")};
  margin: 0 auto;
  padding: 28px 20px 100px;

  @media (min-width: 768px) {
    padding: 44px 48px 140px;
  }
`;

const TitleEditable = styled(ContentEditable)`
  display: block;
  width: 100%;
  font-size: 2.15em;
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: -0.01em;
  color: var(--foreground);
  outline: none;
  margin-bottom: 10px;
`;

const MetaLine = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 24px;
  font-size: 12.5px;
  color: var(--muted-foreground);
`;

const DraftBadge = styled.span`
  padding: 1px 7px;
  border-radius: 5px;
  background: var(--accent);
  font-size: 11px;
  font-weight: 500;
  color: var(--foreground);
`;

const ProseWrap = styled.div`
  min-height: 360px;
`;

const RightControls = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const SaveStatus = styled.span<{ $visible: boolean }>`
  font-size: 12px;
  color: var(--muted-foreground);
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transition: opacity 0.25s ease;
  margin-right: 4px;
`;

const TocToggleButton = styled(SubbarIconButton)`
  display: none;
  @media (min-width: 1024px) {
    display: inline-flex;
  }
`;
