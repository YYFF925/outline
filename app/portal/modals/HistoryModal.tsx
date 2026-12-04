import { observer } from "mobx-react";
import * as React from "react";
import { toast } from "sonner";
import styled from "styled-components";
import type Document from "~/models/Document";
import type Revision from "~/models/Revision";
import RevisionViewer from "~/scenes/Document/components/RevisionViewer";
import useStores from "~/hooks/useStores";
import {
  PortalModalShell,
  PrimaryButton,
  SecondaryButton,
} from "../modals/PortalModalShell";
import { formatPortalRelativeTime } from "../utils/tree";

interface HistoryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: Document;
  initialRevisionId?: string;
  onRestored?: () => void;
}

/**
 * Revision history viewer & restore modal reusing `revisions` store and
 * Outline's native `RevisionViewer`.
 *
 * @param props Modal open state, target document, optional revisionId, and restore callback.
 * @returns HistoryModal component.
 */
export const HistoryModal = observer(function HistoryModal({
  open,
  onOpenChange,
  document,
  initialRevisionId,
  onRestored,
}: HistoryModalProps) {
  const { revisions } = useStores();
  const [selectedId, setSelectedId] = React.useState<string | undefined>(
    initialRevisionId
  );
  const [loadingList, setLoadingList] = React.useState(false);
  const [restoring, setRestoring] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      return;
    }

    let active = true;
    setLoadingList(true);
    void revisions
      .fetchPage({ documentId: document.id, limit: 30 })
      .then((list) => {
        if (!active) {
          return;
        }
        const preferred = initialRevisionId ?? list[0]?.id;
        setSelectedId(preferred);
        if (preferred) {
          return revisions.fetch(preferred, { force: true });
        }
        return undefined;
      })
      .finally(() => {
        if (active) {
          setLoadingList(false);
        }
      });

    return () => {
      active = false;
    };
  }, [document.id, initialRevisionId, open, revisions]);

  const revisionList: Revision[] = revisions.getByDocumentId(document.id);
  const selectedRevision = selectedId ? revisions.get(selectedId) : undefined;

  const handleSelectRevision = async (revId: string) => {
    setSelectedId(revId);
    await revisions.fetch(revId, { force: true });
  };

  const handleRestore = async () => {
    if (!selectedRevision) {
      return;
    }

    setRestoring(true);
    try {
      await document.restore({ revisionId: selectedRevision.id });
      toast.success("已恢复到选定历史版本");
      onOpenChange(false);
      onRestored?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "恢复版本失败");
    } finally {
      setRestoring(false);
    }
  };

  return (
    <PortalModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="历史版本"
      maxWidth="780px"
    >
      <Layout>
        <Timeline>
          {loadingList && revisionList.length === 0 ? (
            <EmptyNote>加载版本历史…</EmptyNote>
          ) : revisionList.length === 0 ? (
            <EmptyNote>暂无历史版本</EmptyNote>
          ) : (
            revisionList.map((rev, index) => (
              <VersionRow
                key={rev.id}
                type="button"
                $active={rev.id === selectedId}
                onClick={() => void handleSelectRevision(rev.id)}
              >
                <VersionTime>
                  {formatPortalRelativeTime(rev.createdAt)}
                </VersionTime>
                <VersionSub>
                  {index === 0 ? "最近保存" : rev.name || "历史快照"}
                </VersionSub>
              </VersionRow>
            ))
          )}
        </Timeline>

        <PreviewPane>
          {selectedRevision?.data ? (
            <PreviewScroll>
              <PreviewTitle>
                {selectedRevision.title || document.title || "未命名文档"}
              </PreviewTitle>
              <RevisionViewer
                id={selectedRevision.id}
                document={document}
                revision={selectedRevision}
                showChanges
              />
            </PreviewScroll>
          ) : (
            <EmptyNote>选择左侧历史版本以预览内容</EmptyNote>
          )}

          <FooterBar>
            <SecondaryButton type="button" onClick={() => onOpenChange(false)}>
              关闭
            </SecondaryButton>
            {selectedRevision &&
              revisionList[0]?.id !== selectedRevision.id && (
                <PrimaryButton
                  type="button"
                  disabled={restoring}
                  onClick={() => void handleRestore()}
                >
                  {restoring ? "恢复中…" : "恢复此版本"}
                </PrimaryButton>
              )}
          </FooterBar>
        </PreviewPane>
      </Layout>
    </PortalModalShell>
  );
});

const Layout = styled.div`
  display: flex;
  flex-direction: column;
  height: 480px;

  @media (min-width: 640px) {
    flex-direction: row;
  }
`;

const Timeline = styled.div`
  width: 100%;
  max-height: 160px;
  overflow-y: auto;
  border-bottom: 1px solid var(--card-border);
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;

  @media (min-width: 640px) {
    width: 220px;
    max-height: none;
    border-bottom: none;
    border-right: 1px solid var(--card-border);
  }
`;

const VersionRow = styled.button<{ $active: boolean }>`
  padding: 8px 10px;
  border: none;
  border-radius: 7px;
  text-align: left;
  font-family: inherit;
  cursor: pointer;
  background: ${({ $active }) =>
    $active
      ? "color-mix(in srgb, var(--foreground) 8%, transparent)"
      : "transparent"};
  color: var(--foreground);

  &:hover {
    background: color-mix(in srgb, var(--foreground) 6%, transparent);
  }
`;

const VersionTime = styled.div`
  font-size: 13px;
  font-weight: 500;
`;

const VersionSub = styled.div`
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--muted-foreground);
`;

const PreviewPane = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
`;

const PreviewScroll = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 18px 22px;
  background: var(--content);
`;

const PreviewTitle = styled.h3`
  margin: 0 0 12px;
  font-size: 18px;
  font-weight: 600;
  color: var(--foreground);
`;

const EmptyNote = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  font-size: 13px;
  color: var(--muted-foreground);
`;

const FooterBar = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--card-border);
`;
