import { observer } from "mobx-react";
import * as React from "react";
import { toast } from "sonner";
import styled from "styled-components";
import { ProsemirrorDataHelper } from "@shared/utils/ProsemirrorDataHelper";
import { UserPreference } from "@shared/types";
import type Document from "~/models/Document";
import useStores from "~/hooks/useStores";
import history from "~/utils/history";
import { homePath } from "~/utils/routeHelpers";
import { usePortalShell } from "../PortalContext";
import { SubbarActionButton } from "../components/PortalSubbar";
import { ConfirmDeleteModal } from "../modals/ConfirmDeleteModal";
import { PublishDraftModal } from "../modals/PublishDraftModal";
import { getPortalDomainIcon, resolveDocumentRoute } from "../utils/hierarchy";
import { formatPortalRelativeTime } from "../utils/tree";

/**
 * Centered single-column Drafts view (`/drafts`) with `+ 新建草稿` in the
 * Subbar and per-row publish / assign-and-publish actions.
 */
export const PortalDraftsScene = observer(function PortalDraftsScene() {
  const { auth, documents, collections } = useStores();
  const portal = usePortalShell();
  const [publishingDoc, setPublishingDoc] = React.useState<Document | null>(
    null
  );

  const handleCreateDraft = React.useCallback(async () => {
    const defaultFullWidth = Boolean(
      auth.user?.getPreference(UserPreference.FullWidthDocuments, false)
    );
    const draft = await documents.create({
      title: "",
      collectionId: null,
      data: ProsemirrorDataHelper.getEmpty(),
      fullWidth: defaultFullWidth,
    });
    history.push(draft.path);
  }, [auth.user, documents]);

  React.useEffect(() => {
    portal.setActiveDomainId(null);
    portal.setSubbarAutoHideDocKey(null);
    portal.setPaletteContextCommand(null);
    portal.setSubbarConfig({
      visible: true,
      breadcrumbs: [
        {
          id: "home",
          label: "首页",
          onClick: () => history.push(homePath()),
        },
        { id: "drafts", label: "草稿箱" },
      ],
      rightSlot: (
        <SubbarActionButton type="button" $primary onClick={handleCreateDraft}>
          + 新建草稿
        </SubbarActionButton>
      ),
    });
  }, [handleCreateDraft, portal]);

  React.useEffect(() => {
    void documents.fetchDrafts({ limit: 100 });
  }, [documents]);

  const docsById = React.useMemo(() => {
    const map = new Map<string, Document>();
    for (const doc of documents.all) {
      map.set(doc.id, doc);
    }
    return map;
  }, [documents.all]);

  const drafts = documents.drafts({});

  const getDraftOrigin = (doc: Document): string => {
    if (!doc.collectionId) {
      return "未归类草稿";
    }

    const col = collections.get(doc.collectionId);
    if (!col) {
      return "已指定领域";
    }

    return `${getPortalDomainIcon(col.icon)} ${col.name}`;
  };

  const handlePublishRow = async (doc: Document) => {
    if (doc.collectionId && doc.parentDocumentId) {
      try {
        await doc.save(undefined, { publish: true });
        const col = collections.get(doc.collectionId);
        await col?.fetchDocuments({ force: true });
        toast.success("已发布到单元");
        history.push(resolveDocumentRoute(doc, col, docsById));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "发布失败");
      }
      return;
    }

    setPublishingDoc(doc);
  };

  return (
    <UtilityScroll>
      <UtilityContainer>
        <HeaderRow>
          <PageTitle>草稿箱</PageTitle>
        </HeaderRow>

        {drafts.length === 0 ? (
          <EmptyBox>
            <EmptyText>暂无草稿</EmptyText>
            <SubbarActionButton
              type="button"
              $primary
              onClick={handleCreateDraft}
            >
              + 新建草稿
            </SubbarActionButton>
          </EmptyBox>
        ) : (
          <ListBox>
            {drafts.map((doc) => {
              const hasUnit = Boolean(doc.collectionId && doc.parentDocumentId);
              return (
                <Row key={doc.id}>
                  <RowMainButton
                    type="button"
                    onClick={() => history.push(doc.path)}
                  >
                    <RowTitle>{doc.title || "无标题草稿"}</RowTitle>
                    <RowMeta>
                      {getDraftOrigin(doc)} · 更新于{" "}
                      {formatPortalRelativeTime(doc.updatedAt)}
                    </RowMeta>
                  </RowMainButton>
                  <RowActions>
                    <RowActionBtn
                      type="button"
                      onClick={() => void handlePublishRow(doc)}
                    >
                      {hasUnit ? "发布" : "归类发布"}
                    </RowActionBtn>
                  </RowActions>
                </Row>
              );
            })}
          </ListBox>
        )}
      </UtilityContainer>

      <PublishDraftModal
        open={Boolean(publishingDoc)}
        onOpenChange={(open) => {
          if (!open) {
            setPublishingDoc(null);
          }
        }}
        document={publishingDoc}
        onPublished={(published) => {
          const col = published.collectionId
            ? collections.get(published.collectionId)
            : undefined;
          history.push(resolveDocumentRoute(published, col, docsById));
        }}
      />
    </UtilityScroll>
  );
});

/**
 * Centered single-column Archive view (`/archive`) supporting restoration to
 * original location (or first active collection fallback) and soft-delete.
 */
export const PortalArchiveScene = observer(function PortalArchiveScene() {
  const { documents, collections } = useStores();
  const portal = usePortalShell();
  const [deletingDoc, setDeletingDoc] = React.useState<Document | null>(null);

  React.useEffect(() => {
    portal.setActiveDomainId(null);
    portal.setSubbarAutoHideDocKey(null);
    portal.setPaletteContextCommand(null);
    portal.setSubbarConfig({
      visible: true,
      breadcrumbs: [
        {
          id: "home",
          label: "首页",
          onClick: () => history.push(homePath()),
        },
        { id: "archive", label: "归档" },
      ],
    });
  }, [portal]);

  React.useEffect(() => {
    void Promise.allSettled([
      collections.fetchAll.ifNeeded(),
      documents.fetchArchived({ limit: 100 }),
    ]);
  }, [collections, documents]);

  const archived = documents.archived;

  const handleRestore = async (doc: Document) => {
    const targetCol =
      (doc.collectionId ? collections.get(doc.collectionId) : undefined) ??
      collections.allActive[0];

    if (!targetCol) {
      toast.error("未找到可恢复的位置");
      return;
    }

    try {
      await doc.restore({ collectionId: targetCol.id });
      toast.success("已恢复");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "恢复失败");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingDoc) {
      return;
    }

    try {
      await deletingDoc.delete();
      toast.success("已移入回收站");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    }
  };

  return (
    <UtilityScroll>
      <UtilityContainer>
        <HeaderRow>
          <PageTitle>归档</PageTitle>
        </HeaderRow>

        {archived.length === 0 ? (
          <EmptyBoxCompact>
            <EmptyText>归档列表为空</EmptyText>
          </EmptyBoxCompact>
        ) : (
          <ListBox>
            {archived.map((doc) => {
              const isUnit = Boolean(
                doc.collectionId &&
                doc.parentDocumentId &&
                !documents.get(doc.parentDocumentId)?.parentDocumentId
              );
              return (
                <Row key={doc.id}>
                  <RowMainButton
                    type="button"
                    onClick={() => history.push(doc.path)}
                  >
                    <TitleWithBadge>
                      <RowTitle>{doc.title || "未命名文档"}</RowTitle>
                      <TypeBadge>{isUnit ? "知识单元" : "文档"}</TypeBadge>
                    </TitleWithBadge>
                    <RowMeta>
                      更新于 {formatPortalRelativeTime(doc.updatedAt)}
                    </RowMeta>
                  </RowMainButton>
                  <RowActions>
                    <RowActionBtn
                      type="button"
                      onClick={() => void handleRestore(doc)}
                    >
                      恢复
                    </RowActionBtn>
                    <RowDangerBtn
                      type="button"
                      onClick={() => setDeletingDoc(doc)}
                    >
                      删除
                    </RowDangerBtn>
                  </RowActions>
                </Row>
              );
            })}
          </ListBox>
        )}
      </UtilityContainer>

      <ConfirmDeleteModal
        open={Boolean(deletingDoc)}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingDoc(null);
          }
        }}
        title="移入回收站"
        description={`确定将「${deletingDoc?.title || "未命名文档"}」移入回收站吗？30 天内可恢复。`}
        onConfirm={handleConfirmDelete}
      />
    </UtilityScroll>
  );
});

/**
 * Centered single-column Trash view (`/trash`) supporting individual restore,
 * permanent delete, and `清空回收站` with confirmation modals.
 */
export const PortalTrashScene = observer(function PortalTrashScene() {
  const { documents, collections } = useStores();
  const portal = usePortalShell();
  const [purgingDoc, setPurgingDoc] = React.useState<Document | null>(null);
  const [emptyConfirmOpen, setEmptyConfirmOpen] = React.useState(false);

  const deleted = documents.deleted({});

  React.useEffect(() => {
    portal.setActiveDomainId(null);
    portal.setSubbarAutoHideDocKey(null);
    portal.setPaletteContextCommand(null);
    portal.setSubbarConfig({
      visible: true,
      breadcrumbs: [
        {
          id: "home",
          label: "首页",
          onClick: () => history.push(homePath()),
        },
        { id: "trash", label: "回收站" },
      ],
      rightSlot:
        deleted.length > 0 ? (
          <DangerSubbarButton
            type="button"
            onClick={() => setEmptyConfirmOpen(true)}
          >
            清空回收站
          </DangerSubbarButton>
        ) : undefined,
    });
  }, [deleted.length, portal]);

  React.useEffect(() => {
    void Promise.allSettled([
      collections.fetchAll.ifNeeded(),
      documents.fetchDeleted({ limit: 100 }),
    ]);
  }, [collections, documents]);

  const handleRestore = async (doc: Document) => {
    const targetCol =
      (doc.collectionId ? collections.get(doc.collectionId) : undefined) ??
      collections.allActive[0];

    if (!targetCol) {
      toast.error("未找到可恢复的位置");
      return;
    }

    try {
      await doc.restore({ collectionId: targetCol.id });
      toast.success("已恢复");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "恢复失败");
    }
  };

  const handleConfirmPurge = async () => {
    if (!purgingDoc) {
      return;
    }

    try {
      await documents.delete(purgingDoc, { permanent: true });
      toast.success("已彻底删除");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "彻底删除失败");
    }
  };

  const handleConfirmEmptyTrash = async () => {
    try {
      await documents.emptyTrash();
      toast.success("已清空回收站");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "清空回收站失败");
    }
  };

  return (
    <UtilityScroll>
      <UtilityContainer>
        <HeaderRow>
          <PageTitle>回收站</PageTitle>
          <RetentionNote>保留 30 天，到期后自动彻底清理</RetentionNote>
        </HeaderRow>

        {deleted.length === 0 ? (
          <EmptyBoxCompact>
            <EmptyText>回收站为空</EmptyText>
          </EmptyBoxCompact>
        ) : (
          <ListBox>
            {deleted.map((doc) => (
              <Row key={doc.id}>
                <RowMainButton
                  type="button"
                  onClick={() => history.push(doc.path)}
                >
                  <RowTitle>{doc.title || "未命名文档"}</RowTitle>
                  <RowMeta>
                    删除于 {formatPortalRelativeTime(doc.deletedAt)}
                  </RowMeta>
                </RowMainButton>
                <RowActions>
                  <RowActionBtn
                    type="button"
                    onClick={() => void handleRestore(doc)}
                  >
                    恢复
                  </RowActionBtn>
                  <RowDangerBtn
                    type="button"
                    onClick={() => setPurgingDoc(doc)}
                  >
                    彻底删除
                  </RowDangerBtn>
                </RowActions>
              </Row>
            ))}
          </ListBox>
        )}
      </UtilityContainer>

      <ConfirmDeleteModal
        open={Boolean(purgingDoc)}
        onOpenChange={(open) => {
          if (!open) {
            setPurgingDoc(null);
          }
        }}
        title="彻底删除"
        confirmLabel="彻底删除"
        description={`确定永久删除「${purgingDoc?.title || "未命名文档"}」吗？此操作无法撤销。`}
        onConfirm={handleConfirmPurge}
      />

      <ConfirmDeleteModal
        open={emptyConfirmOpen}
        onOpenChange={setEmptyConfirmOpen}
        title="清空回收站"
        confirmLabel="全部彻底删除"
        description="确定清空回收站吗？所有已删除文档将被永久清除且无法恢复。"
        onConfirm={handleConfirmEmptyTrash}
      />
    </UtilityScroll>
  );
});

const UtilityScroll = styled.div`
  flex: 1;
  overflow-y: auto;
  background: var(--background);
`;

const UtilityContainer = styled.div`
  max-width: 896px;
  margin: 0 auto;
  padding: 32px 20px;
  display: flex;
  flex-direction: column;
  gap: 24px;

  @media (min-width: 640px) {
    padding: 32px;
  }
`;

const HeaderRow = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
`;

const PageTitle = styled.h1`
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--foreground);
`;

const RetentionNote = styled.span`
  font-size: 12px;
  color: var(--muted-foreground);
`;

const ListBox = styled.div`
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--card);
  overflow: hidden;
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--card-border);

  &:last-child {
    border-bottom: none;
  }
`;

const RowMainButton = styled.button`
  min-width: 0;
  flex: 1;
  padding: 0;
  border: none;
  background: transparent;
  text-align: left;
  font-family: inherit;
  cursor: pointer;
`;

const TitleWithBadge = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
`;

const RowTitle = styled.div`
  font-size: 14px;
  font-weight: 500;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const TypeBadge = styled.span`
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--accent);
  font-size: 11px;
  color: var(--muted-foreground);
`;

const RowMeta = styled.div`
  margin-top: 3px;
  font-size: 12px;
  color: var(--muted-foreground);
`;

const RowActions = styled.div`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 6px;
`;

const RowActionBtn = styled.button`
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--background);
  color: var(--foreground);
  font-size: 12.5px;
  font-family: inherit;
  cursor: pointer;

  &:hover {
    background: color-mix(in srgb, var(--foreground) 5%, transparent);
  }
`;

const RowDangerBtn = styled(RowActionBtn)`
  color: var(--portal-danger);
`;

const DangerSubbarButton = styled.button`
  height: 28px;
  padding: 0 11px;
  border-radius: 7px;
  border: none;
  background: var(--portal-danger-bg);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
`;

const EmptyBox = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  padding: 96px 16px;
`;

const EmptyBoxCompact = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 80px 16px;
`;

const EmptyText = styled.p`
  margin: 0;
  font-size: 13.5px;
  color: var(--muted-foreground);
`;
