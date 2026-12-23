import { observer } from "mobx-react";
import * as React from "react";
import styled from "styled-components";
import { UserPreference } from "@shared/types";
import { ProsemirrorDataHelper } from "@shared/utils/ProsemirrorDataHelper";
import type Collection from "~/models/Collection";
import type Document from "~/models/Document";
import useStores from "~/hooks/useStores";
import history from "~/utils/history";
import { usePortalShell } from "../PortalContext";
import { StarIcon } from "../components/PortalIcons";
import { DomainFormModal } from "../modals/DomainFormModal";
import { getPortalDomainIcon, resolveDocumentRoute } from "../utils/hierarchy";
import {
  extractPlainTextFromProsemirror,
  formatPortalRelativeTime,
} from "../utils/tree";

/**
 * Portal Home Scene (`/home`): centered `max-w-6xl` single-column dashboard
 * hiding empty sections and ordering populated sections: Continue Reading
 * (max 4), Starred, Knowledge Domains, and Recent Updates (max 8).
 */
export const PortalHomeScene = observer(function PortalHomeScene() {
  const { auth, documents, collections, stars } = useStores();
  const portal = usePortalShell();
  const [hydrated, setHydrated] = React.useState(false);
  const [newDomainOpen, setNewDomainOpen] = React.useState(false);

  React.useEffect(() => {
    portal.setActiveDomainId(null);
    portal.setSubbarAutoHideDocKey(null);
    portal.setPaletteContextCommand(null);
    portal.setSubbarConfig({
      visible: false,
      breadcrumbs: [],
    });
  }, [portal]);

  React.useEffect(() => {
    let active = true;
    void Promise.allSettled([
      collections.fetchAll
        .ifNeeded()
        .then(() =>
          Promise.allSettled(
            collections.allActive.map((col) => col.fetchDocuments())
          )
        ),
      documents.fetchRecentlyViewed({ limit: 4 }),
      documents.fetchRecentlyUpdated({ limit: 8 }),
      stars.fetchPage({ limit: 50 }),
    ]).finally(() => {
      if (active) {
        setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, [collections, documents, stars]);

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

  const docsById = React.useMemo(() => {
    const map = new Map<string, Document>();
    for (const doc of documents.all) {
      map.set(doc.id, doc);
    }
    return map;
  }, [documents.all]);

  const getFullPathLabel = React.useCallback(
    (doc: Document): string => {
      if (!doc.collectionId) {
        return "草稿箱";
      }

      const col = collections.get(doc.collectionId);
      if (!col) {
        return "知识库";
      }

      const prefix = `${getPortalDomainIcon(col.icon)} ${col.name}`;
      const pathNodes = col.pathToDocument(doc.id);
      if (pathNodes.length <= 1) {
        return prefix;
      }

      const parents = pathNodes.slice(0, -1).map((n) => n.title);
      return `${prefix} / ${parents.join(" / ")}`;
    },
    [collections]
  );

  const handleOpenDocument = React.useCallback(
    (doc: Document) => {
      const col = doc.collectionId
        ? collections.get(doc.collectionId)
        : undefined;
      history.push(resolveDocumentRoute(doc, col, docsById));
    },
    [collections, docsById]
  );

  const handleOpenDomain = React.useCallback(
    (col: Collection) => {
      const remembered = portal.getSelectedCategory(col.id);
      const target = remembered
        ? `${col.path}?category=${encodeURIComponent(remembered)}`
        : col.path;
      history.push(target);
    },
    [portal]
  );

  const continueReading = documents.recentlyViewed.slice(0, 4);
  const starredDocs = stars.orderedData
    .map((star) =>
      star.documentId ? documents.get(star.documentId) : undefined
    )
    .filter((doc): doc is Document =>
      Boolean(doc && !doc.isDeleted && !doc.isArchived)
    );
  const domains = collections.allActive;
  const recentUpdates = documents.recentlyUpdated.slice(0, 8);
  const isAllEmpty =
    hydrated &&
    continueReading.length === 0 &&
    starredDocs.length === 0 &&
    domains.length === 0 &&
    recentUpdates.length === 0;

  const countDomainUnits = (col: Collection): number => {
    const roots = col.sortedDocuments ?? col.documents ?? [];
    let count = 0;
    for (const root of roots) {
      if ((root.children?.length ?? 0) > 0) {
        count += root.children.length;
      } else {
        const doc = docsById.get(root.id);
        if (doc && doc.isEmpty === false) {
          count += 1;
        }
      }
    }
    return count;
  };

  return (
    <ScrollStage>
      <Container>
        {isAllEmpty && (
          <EmptyState>
            <EmptyTitle>开始构建你的知识库</EmptyTitle>
            <EmptyActions>
              <EmptyPrimaryBtn
                type="button"
                onClick={() => setNewDomainOpen(true)}
              >
                + 新建领域
              </EmptyPrimaryBtn>
              <EmptySecondaryBtn
                type="button"
                onClick={() => void handleCreateDraft()}
              >
                新建草稿
              </EmptySecondaryBtn>
            </EmptyActions>
          </EmptyState>
        )}

        {continueReading.length > 0 && (
          <Section>
            <SectionTitle>继续阅读</SectionTitle>
            <FourColGrid>
              {continueReading.map((doc) => (
                <CardButton
                  key={doc.id}
                  type="button"
                  onClick={() => handleOpenDocument(doc)}
                >
                  <CardTitle>{doc.title || "未命名文档"}</CardTitle>
                  <CardSubtle>{getFullPathLabel(doc)}</CardSubtle>
                </CardButton>
              ))}
            </FourColGrid>
          </Section>
        )}

        {starredDocs.length > 0 && (
          <Section>
            <SectionTitle>收藏</SectionTitle>
            <StarGrid>
              {starredDocs.map((doc) => (
                <StarRow
                  key={doc.id}
                  type="button"
                  className="portal-soft-hover"
                  onClick={() => handleOpenDocument(doc)}
                >
                  <StarIcon size={14} filled />
                  <StarTitle>{doc.title || "未命名文档"}</StarTitle>
                </StarRow>
              ))}
            </StarGrid>
          </Section>
        )}

        {domains.length > 0 && (
          <Section>
            <SectionTitle>知识领域</SectionTitle>
            <FourColGrid>
              {domains.map((col) => (
                <CardButton
                  key={col.id}
                  type="button"
                  onClick={() => handleOpenDomain(col)}
                >
                  <DomainCardHeader>
                    <DomainEmoji>{getPortalDomainIcon(col.icon)}</DomainEmoji>
                    <DomainTitle>{col.name}</DomainTitle>
                  </DomainCardHeader>
                  <DomainDesc>
                    {extractPlainTextFromProsemirror(col.data, 120) ? (
                      extractPlainTextFromProsemirror(col.data, 120)
                    ) : (
                      <MutedEmpty>暂无简介</MutedEmpty>
                    )}
                  </DomainDesc>
                  <DomainMeta>{countDomainUnits(col)} 个知识单元</DomainMeta>
                </CardButton>
              ))}
            </FourColGrid>
          </Section>
        )}

        {recentUpdates.length > 0 && (
          <Section>
            <SectionTitle>最近更新</SectionTitle>
            <ListCard>
              {recentUpdates.map((doc) => (
                <RecentRow
                  key={doc.id}
                  type="button"
                  className="portal-soft-hover"
                  onClick={() => handleOpenDocument(doc)}
                >
                  <RecentLeft>
                    <RecentTitle>{doc.title || "未命名文档"}</RecentTitle>
                    <RecentPath>{getFullPathLabel(doc)}</RecentPath>
                  </RecentLeft>
                  <RecentTime>
                    {formatPortalRelativeTime(doc.updatedAt)}
                  </RecentTime>
                </RecentRow>
              ))}
            </ListCard>
          </Section>
        )}
      </Container>

      <DomainFormModal
        open={newDomainOpen}
        onOpenChange={setNewDomainOpen}
        onSaved={(col) => history.push(col.path)}
      />
    </ScrollStage>
  );
});

const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  padding: 112px 20px;
  text-align: center;
`;

const EmptyTitle = styled.h1`
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  color: var(--foreground);
`;

const EmptyActions = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const EmptyPrimaryBtn = styled.button`
  height: 34px;
  padding: 0 16px;
  border: none;
  border-radius: 8px;
  background: var(--primary);
  color: var(--primary-foreground);
  font-size: 13.5px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;

  &:hover {
    opacity: 0.92;
  }
`;

const EmptySecondaryBtn = styled.button`
  height: 34px;
  padding: 0 16px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--foreground);
  font-size: 13.5px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;

  &:hover {
    border-color: color-mix(in srgb, var(--primary) 40%, var(--border));
  }
`;

const ScrollStage = styled.div`
  flex: 1;
  overflow-y: auto;
  background: var(--background);
`;

const Container = styled.div`
  max-width: 1152px;
  margin: 0 auto;
  padding: 36px 20px;
  display: flex;
  flex-direction: column;
  gap: 36px;

  @media (min-width: 640px) {
    padding: 36px 32px;
  }
`;

const Section = styled.section`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const SectionTitle = styled.h2`
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted-foreground);
`;

const FourColGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(1, minmax(0, 1fr));
  gap: 12px;

  @media (min-width: 640px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (min-width: 1024px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
`;

const CardButton = styled.button`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  text-align: left;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--foreground);
  font-family: inherit;
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;

  &:hover {
    border-color: color-mix(in srgb, var(--primary) 40%, var(--border));
    box-shadow: 0 2px 12px rgba(15, 23, 42, 0.05);
  }
`;

const CardTitle = styled.div`
  width: 100%;
  font-size: 14px;
  font-weight: 500;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const CardSubtle = styled.div`
  width: 100%;
  margin-top: 6px;
  font-size: 12px;
  color: var(--muted-foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const StarGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(1, minmax(0, 1fr));
  gap: 4px 12px;

  @media (min-width: 768px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (min-width: 1024px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
`;

const StarRow = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--foreground);
  font-family: inherit;
  font-size: 13.5px;
  text-align: left;
  cursor: pointer;
`;

const StarTitle = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const DomainCardHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
`;

const DomainEmoji = styled.span`
  font-size: 16px;
  line-height: 1;
`;

const DomainTitle = styled.span`
  font-size: 15px;
  font-weight: 600;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const DomainDesc = styled.div`
  margin-top: 8px;
  font-size: 13px;
  line-height: 1.5;
  color: var(--muted-foreground);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 39px;
`;

const MutedEmpty = styled.span`
  opacity: 0.6;
`;

const DomainMeta = styled.div`
  margin-top: 10px;
  padding-top: 8px;
  width: 100%;
  border-top: 1px solid var(--card-border);
  font-size: 12px;
  color: var(--muted-foreground);
`;

const ListCard = styled.div`
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--card);
  overflow: hidden;
`;

const RecentRow = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  padding: 11px 16px;
  border: none;
  border-bottom: 1px solid var(--card-border);
  background: transparent;
  text-align: left;
  font-family: inherit;
  cursor: pointer;

  &:last-child {
    border-bottom: none;
  }
`;

const RecentLeft = styled.div`
  min-width: 0;
  flex: 1;
`;

const RecentTitle = styled.div`
  font-size: 14px;
  font-weight: 500;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const RecentPath = styled.div`
  margin-top: 2px;
  font-size: 12px;
  color: var(--muted-foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const RecentTime = styled.span`
  flex-shrink: 0;
  font-size: 12px;
  color: var(--muted-foreground);
`;
