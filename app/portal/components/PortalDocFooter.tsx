import { observer } from "mobx-react";
import * as React from "react";
import styled from "styled-components";
import type { NavigationNode } from "@shared/types";
import type Document from "~/models/Document";
import useStores from "~/hooks/useStores";
import history from "~/utils/history";
import { getPortalDomainIcon, resolveDocumentRoute } from "../utils/hierarchy";
import { formatPortalRelativeTime, getPrevNextNodes } from "../utils/tree";
import { ArrowLeftIcon, ArrowRightIcon } from "./PortalIcons";

interface PortalDocFooterProps {
  document: Document;
  unitRoot?: NavigationNode;
  childNodes: NavigationNode[];
}

/**
 * Renders the three on-demand bottom sections of a Knowledge Unit document:
 * 1) Sub-documents (`下级文档` 1–2 col cards, title + updated time, zero icons),
 * 2) Backlinks (`被引用`, fetched via `documents.fetchRelationships`), and
 * 3) Sequential `上一篇 / 下一篇` unit navigation.
 *
 * @param props Active document, unit root node, and direct child nodes.
 * @returns PortalDocFooter component or null if nothing applies.
 */
export const PortalDocFooter = observer(function PortalDocFooter({
  document,
  unitRoot,
  childNodes,
}: PortalDocFooterProps) {
  const { documents, collections } = useStores();

  React.useEffect(() => {
    if (!document.isDraft && !document.isDeleted) {
      void documents.fetchRelationships(document.id);
    }
  }, [document.id, document.isDeleted, document.isDraft, documents]);

  const docsById = React.useMemo(() => {
    const map = new Map<string, Document>();
    for (const doc of documents.all) {
      map.set(doc.id, doc);
    }
    return map;
  }, [documents.all]);

  const backlinks = React.useMemo(
    () =>
      document.backlinks.filter((sourceDoc) => {
        if (sourceDoc.id === document.id || sourceDoc.isDeleted) {
          return false;
        }

        const col = sourceDoc.collectionId
          ? collections.get(sourceDoc.collectionId)
          : undefined;
        if (!col) {
          return true;
        }

        const path = col.pathToDocument(sourceDoc.id);
        if (path.length === 1 && (path[0].children?.length ?? 0) > 0) {
          return false;
        }
        return true;
      }),
    [collections, document.backlinks, document.id]
  );

  const { prev, next } = React.useMemo(() => {
    if (!unitRoot) {
      return {};
    }

    return getPrevNextNodes(unitRoot, document.id);
  }, [document.id, unitRoot]);

  const getPathLabel = (doc: Document): string => {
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

    return `${prefix} / ${pathNodes
      .slice(0, -1)
      .map((n) => n.title)
      .join(" / ")}`;
  };

  const navigateNode = (node: NavigationNode) => {
    const targetDoc = documents.get(node.id);
    if (!targetDoc) {
      history.push(node.url);
      return;
    }

    const col = targetDoc.collectionId
      ? collections.get(targetDoc.collectionId)
      : undefined;
    history.push(resolveDocumentRoute(targetDoc, col, docsById));
  };

  const navigateDoc = (doc: Document) => {
    const col = doc.collectionId
      ? collections.get(doc.collectionId)
      : undefined;
    history.push(resolveDocumentRoute(doc, col, docsById));
  };

  if (childNodes.length === 0 && backlinks.length === 0 && !prev && !next) {
    return null;
  }

  return (
    <FooterRoot>
      {childNodes.length > 0 && (
        <SubDocsSection>
          <SectionLabel>下级文档</SectionLabel>
          <SubDocsGrid>
            {childNodes.map((child) => {
              const childDoc = documents.get(child.id);
              return (
                <SubDocCard
                  key={child.id}
                  type="button"
                  onClick={() => navigateNode(child)}
                >
                  <SubDocTitle>{childDoc?.title ?? child.title}</SubDocTitle>
                  <SubDocTime>
                    更新于 {formatPortalRelativeTime(childDoc?.updatedAt)}
                  </SubDocTime>
                </SubDocCard>
              );
            })}
          </SubDocsGrid>
        </SubDocsSection>
      )}

      {backlinks.length > 0 && (
        <BacklinksSection>
          <SectionLabel>被引用</SectionLabel>
          <BacklinkList>
            {backlinks.map((sourceDoc) => (
              <BacklinkRow
                key={sourceDoc.id}
                type="button"
                className="portal-soft-hover"
                onClick={() => navigateDoc(sourceDoc)}
              >
                <BacklinkTitle>{sourceDoc.title || "未命名文档"}</BacklinkTitle>
                <BacklinkPath>{getPathLabel(sourceDoc)}</BacklinkPath>
              </BacklinkRow>
            ))}
          </BacklinkList>
        </BacklinksSection>
      )}

      {(prev || next) && (
        <PrevNextGrid>
          {prev ? (
            <NavCard type="button" onClick={() => navigateNode(prev)}>
              <NavDirection>
                <ArrowLeftIcon size={13} />
                <span>上一篇</span>
              </NavDirection>
              <NavTitle>{prev.title || "未命名文档"}</NavTitle>
            </NavCard>
          ) : (
            <span />
          )}

          {next ? (
            <NavCard
              type="button"
              $alignRight
              onClick={() => navigateNode(next)}
            >
              <NavDirection $alignRight>
                <span>下一篇</span>
                <ArrowRightIcon size={13} />
              </NavDirection>
              <NavTitle>{next.title || "未命名文档"}</NavTitle>
            </NavCard>
          ) : (
            <span />
          )}
        </PrevNextGrid>
      )}
    </FooterRoot>
  );
});

const FooterRoot = styled.div`
  display: flex;
  flex-direction: column;
`;

const SectionLabel = styled.h3`
  margin: 0 0 12px;
  font-size: 13px;
  font-weight: 600;
  color: var(--muted-foreground);
`;

const SubDocsSection = styled.section`
  margin-top: 56px;
`;

const SubDocsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(1, minmax(0, 1fr));
  gap: 10px;

  @media (min-width: 640px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

const SubDocCard = styled.button`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 12px 14px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--card);
  text-align: left;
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

const SubDocTitle = styled.div`
  width: 100%;
  font-size: 14px;
  font-weight: 500;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const SubDocTime = styled.div`
  margin-top: 4px;
  font-size: 12px;
  color: var(--muted-foreground);
`;

const BacklinksSection = styled.section`
  margin-top: 48px;
`;

const BacklinkList = styled.div`
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--card);
  overflow: hidden;
`;

const BacklinkRow = styled.button`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  width: 100%;
  padding: 10px 14px;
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

const BacklinkTitle = styled.div`
  font-size: 13.5px;
  font-weight: 500;
  color: var(--foreground);
`;

const BacklinkPath = styled.div`
  margin-top: 2px;
  font-size: 12px;
  color: var(--muted-foreground);
`;

const PrevNextGrid = styled.nav`
  margin-top: 48px;
  padding-top: 24px;
  border-top: 1px solid var(--border);
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
`;

const NavCard = styled.button<{ $alignRight?: boolean }>`
  display: flex;
  flex-direction: column;
  align-items: ${({ $alignRight }) => ($alignRight ? "flex-end" : "flex-start")};
  padding: 12px 14px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--card);
  text-align: ${({ $alignRight }) => ($alignRight ? "right" : "left")};
  font-family: inherit;
  cursor: pointer;
  transition: border-color 0.15s ease;

  &:hover {
    border-color: color-mix(in srgb, var(--primary) 40%, var(--border));
  }
`;

const NavDirection = styled.div<{ $alignRight?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--muted-foreground);
`;

const NavTitle = styled.div`
  margin-top: 4px;
  max-width: 100%;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;
