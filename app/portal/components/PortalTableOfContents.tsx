import { observer } from "mobx-react";
import styled from "styled-components";
import { useArticleScrollSpy } from "../hooks/useArticleScrollSpy";

interface PortalTableOfContentsProps {
  visible: boolean;
  scrollElement: HTMLElement | null;
  docId: string;
}

/**
 * Right-column sticky `240px` Table of Contents (`本页目录`) hidden below
 * `1024px`, rendering `h2`/`h3` headings with scroll-synced left indicator bar.
 *
 * @param props Visibility toggle, `#article` scroll element, and document ID.
 * @returns PortalTableOfContents component or null when toggled hidden.
 */
export const PortalTableOfContents = observer(function PortalTableOfContents({
  visible,
  scrollElement,
  docId,
}: PortalTableOfContentsProps) {
  const { headings, activeId, handleSelectHeading } = useArticleScrollSpy(
    scrollElement,
    docId
  );

  if (!visible) {
    return null;
  }

  return (
    <TocAside aria-label="本页目录">
      <TocTitle>本页目录</TocTitle>
      {headings.length === 0 ? (
        <EmptyToc>当前文档暂无子标题</EmptyToc>
      ) : (
        <TocList>
          {headings.map((item) => {
            const isActive = item.id === activeId;
            return (
              <TocItem
                key={item.id}
                type="button"
                $level={item.level}
                $active={isActive}
                onClick={() => handleSelectHeading(item.id)}
              >
                {item.title || "未命名章节"}
              </TocItem>
            );
          })}
        </TocList>
      )}
    </TocAside>
  );
});

const TocAside = styled.aside`
  display: none;
  flex-shrink: 0;
  width: 240px;
  padding: 44px 16px 32px;
  overflow-y: auto;
  background: var(--content);

  @media (min-width: 1024px) {
    display: block;
  }
`;

const TocTitle = styled.div`
  margin-bottom: 10px;
  padding-left: 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted-foreground);
`;

const EmptyToc = styled.div`
  padding-left: 10px;
  font-size: 12.5px;
  color: var(--placeholder);
`;

const TocList = styled.nav`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const TocItem = styled.button<{ $level: 2 | 3; $active: boolean }>`
  position: relative;
  width: 100%;
  padding: 5px 8px 5px ${({ $level }) => ($level === 3 ? "24px" : "10px")};
  border: none;
  border-radius: 6px;
  background: transparent;
  text-align: left;
  font-family: inherit;
  font-size: 13px;
  line-height: 1.45;
  font-weight: ${({ $active }) => ($active ? 500 : 400)};
  color: ${({ $active }) =>
    $active ? "var(--foreground)" : "var(--muted-foreground)"};
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  &:hover {
    color: var(--foreground);
  }

  &::before {
    content: ${({ $active }) => ($active ? '""' : "none")};
    position: absolute;
    left: 0;
    top: 6px;
    bottom: 6px;
    width: 2px;
    border-radius: 2px;
    background: var(--primary);
  }
`;
