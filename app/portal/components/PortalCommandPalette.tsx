import { observer } from "mobx-react";
import * as React from "react";
import styled from "styled-components";
import { UserPreference } from "@shared/types";
import { ProsemirrorDataHelper } from "@shared/utils/ProsemirrorDataHelper";
import type Document from "~/models/Document";
import { Theme } from "~/stores/UiStore";
import useStores from "~/hooks/useStores";
import type { SearchResult } from "~/types";
import history from "~/utils/history";
import {
  archivePath,
  draftsPath,
  homePath,
  settingsPath,
  trashPath,
} from "~/utils/routeHelpers";
import { usePortalShell } from "../PortalContext";
import { DomainFormModal } from "../modals/DomainFormModal";
import { getPortalDomainIcon, resolveDocumentRoute } from "../utils/hierarchy";
import { SearchIcon } from "./PortalIcons";

interface PaletteEntry {
  id: string;
  section: "recent" | "docs" | "commands";
  title: string;
  subtitle?: string;
  snippet?: string;
  hint?: string;
  onRun: () => void;
}

interface PortalCommandPaletteProps {
  open: boolean;
  initialQuery?: string;
  onClose: () => void;
}

/**
 * Global `⌘K` / `Ctrl+K` search and command palette (`z-index: 50`). Shows
 * recently viewed documents and context commands when empty, or live full-text
 * `documents.search` results with highlighted `<mark>` snippets and full paths.
 *
 * @param props Palette visibility, optional initial query, and close callback.
 * @returns PortalCommandPalette component or null when closed.
 */
export const PortalCommandPalette = observer(function PortalCommandPalette({
  open,
  initialQuery = "",
  onClose,
}: PortalCommandPaletteProps) {
  const { auth, documents, collections, ui } = useStores();
  const portal = usePortalShell();
  const [query, setQuery] = React.useState(initialQuery);
  const [results, setResults] = React.useState<SearchResult[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [newDomainOpen, setNewDomainOpen] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const itemRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  React.useEffect(() => {
    if (!open) {
      return;
    }

    setQuery(initialQuery);
    setSelectedIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(timer);
  }, [initialQuery, open]);

  React.useEffect(() => {
    if (!open) {
      return;
    }

    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await documents.search({ query: trimmed, limit: 20 });
        if (!cancelled) {
          setResults(res);
          setSelectedIndex(0);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [documents, open, query]);

  const docsById = React.useMemo(() => {
    const map = new Map<string, Document>();
    for (const doc of documents.all) {
      map.set(doc.id, doc);
    }
    return map;
  }, [documents.all]);

  const buildDocPathLabel = React.useCallback(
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

      const parentNames = pathNodes.slice(0, -1).map((n) => n.title);
      return `${prefix} / ${parentNames.join(" / ")}`;
    },
    [collections]
  );

  const openDoc = React.useCallback(
    (doc: Document) => {
      const col = doc.collectionId
        ? collections.get(doc.collectionId)
        : undefined;
      const target = resolveDocumentRoute(doc, col, docsById);
      onClose();
      history.push(target);
    },
    [collections, docsById, onClose]
  );

  const handleCreateOrphanDraft = React.useCallback(async () => {
    onClose();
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
  }, [auth.user, documents, onClose]);

  const isDark = ui.resolvedTheme === Theme.Dark;
  const sidebarCollapsed = ui.sidebarCollapsed;

  const baseCommands: PaletteEntry[] = React.useMemo(() => {
    const list: PaletteEntry[] = [];
    if (portal.paletteContextCommand) {
      list.push({
        id: portal.paletteContextCommand.id,
        section: "commands",
        title: portal.paletteContextCommand.label,
        hint: portal.paletteContextCommand.hint,
        onRun: () => {
          onClose();
          portal.paletteContextCommand?.onRun();
        },
      });
    }

    list.push(
      {
        id: "cmd-new-draft",
        section: "commands",
        title: "新建草稿",
        onRun: () => {
          void handleCreateOrphanDraft();
        },
      },
      {
        id: "cmd-home",
        section: "commands",
        title: "回到首页",
        onRun: () => {
          onClose();
          history.push(homePath());
        },
      },
      {
        id: "cmd-drafts",
        section: "commands",
        title: "打开草稿箱",
        onRun: () => {
          onClose();
          history.push(draftsPath());
        },
      },
      {
        id: "cmd-archive",
        section: "commands",
        title: "打开归档",
        onRun: () => {
          onClose();
          history.push(archivePath());
        },
      },
      {
        id: "cmd-trash",
        section: "commands",
        title: "打开回收站",
        onRun: () => {
          onClose();
          history.push(trashPath());
        },
      },
      {
        id: "cmd-settings",
        section: "commands",
        title: "打开设置",
        onRun: () => {
          onClose();
          history.push(settingsPath());
        },
      },
      {
        id: "cmd-new-domain",
        section: "commands",
        title: "新建领域",
        onRun: () => {
          onClose();
          setNewDomainOpen(true);
        },
      },
      {
        id: "cmd-toggle-sidebar",
        section: "commands",
        title: sidebarCollapsed ? "展开侧栏" : "收起侧栏",
        hint: "Ctrl+.",
        onRun: () => {
          onClose();
          if (window.innerWidth < 768) {
            portal.toggleMobileDrawer();
          } else {
            ui.toggleCollapsedSidebar();
          }
        },
      },
      {
        id: "cmd-theme",
        section: "commands",
        title: isDark ? "切换为浅色模式" : "切换为深色模式",
        onRun: () => {
          ui.setTheme(isDark ? Theme.Light : Theme.Dark);
          onClose();
        },
      },
      {
        id: "cmd-shortcuts",
        section: "commands",
        title: "查看键盘快捷键",
        hint: "?",
        onRun: () => {
          onClose();
          portal.openShortcutsModal();
        },
      }
    );
    return list;
  }, [handleCreateOrphanDraft, isDark, onClose, portal, sidebarCollapsed, ui]);

  const entries: PaletteEntry[] = React.useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      const recentEntries: PaletteEntry[] = documents.recentlyViewed
        .slice(0, 5)
        .map((doc) => ({
          id: `recent-${doc.id}`,
          section: "recent",
          title: doc.title || "未命名文档",
          subtitle: buildDocPathLabel(doc),
          onRun: () => openDoc(doc),
        }));
      return [...recentEntries, ...baseCommands];
    }

    const docEntries: PaletteEntry[] = results.map((item) => ({
      id: `doc-${item.document.id}`,
      section: "docs",
      title: item.document.title || "未命名文档",
      subtitle: buildDocPathLabel(item.document),
      snippet: item.context,
      onRun: () => openDoc(item.document),
    }));

    const matchedCommands = baseCommands.filter((cmd) =>
      cmd.title.toLowerCase().includes(trimmed)
    );
    return [...docEntries, ...matchedCommands];
  }, [
    baseCommands,
    buildDocPathLabel,
    documents.recentlyViewed,
    openDoc,
    query,
    results,
  ]);

  React.useEffect(() => {
    const el = itemRefs.current[selectedIndex];
    el?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (entries.length > 0) {
        setSelectedIndex((prev) => (prev + 1) % entries.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (entries.length > 0) {
        setSelectedIndex(
          (prev) => (prev - 1 + entries.length) % entries.length
        );
      }
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      entries[selectedIndex]?.onRun();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <>
      {open && (
        <Backdrop onClick={onClose}>
          <DialogCard onClick={(e) => e.stopPropagation()}>
            <SearchInputRow>
              <SearchIcon size={16} />
              <SearchInput
                ref={inputRef}
                value={query}
                placeholder="搜索文档标题、正文，或输入命令…"
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
              />
              <EscHint>ESC</EscHint>
            </SearchInputRow>

            <ResultsList>
              {loading && entries.length === 0 ? (
                <EmptyMessage>搜索中…</EmptyMessage>
              ) : entries.length === 0 ? (
                <EmptyMessage>
                  没有找到与「{query.trim()}」相关的内容
                </EmptyMessage>
              ) : (
                entries.map((entry, idx) => {
                  const prevSection = entries[idx - 1]?.section;
                  const showGroupLabel = entry.section !== prevSection;
                  const groupTitle =
                    entry.section === "recent"
                      ? "最近浏览"
                      : entry.section === "docs"
                        ? "文档"
                        : "命令";

                  return (
                    <React.Fragment key={entry.id}>
                      {showGroupLabel && <GroupLabel>{groupTitle}</GroupLabel>}
                      <ResultItem
                        ref={(el) => {
                          itemRefs.current[idx] = el;
                        }}
                        type="button"
                        $selected={idx === selectedIndex}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        onClick={entry.onRun}
                      >
                        <ResultMain>
                          <ResultTitle>
                            <HighlightedText
                              text={entry.title}
                              query={query.trim()}
                            />
                          </ResultTitle>
                          {entry.subtitle && (
                            <ResultPath>{entry.subtitle}</ResultPath>
                          )}
                          {entry.snippet && (
                            <ResultSnippet>
                              <HighlightedText
                                text={entry.snippet}
                                query={query.trim()}
                              />
                            </ResultSnippet>
                          )}
                        </ResultMain>
                        {entry.hint && <ResultHint>{entry.hint}</ResultHint>}
                      </ResultItem>
                    </React.Fragment>
                  );
                })
              )}
            </ResultsList>
          </DialogCard>
        </Backdrop>
      )}

      <DomainFormModal
        open={newDomainOpen}
        onOpenChange={setNewDomainOpen}
        onSaved={(col) => history.push(col.path)}
      />
    </>
  );
});

function HighlightedText({ text, query }: { text: string; query: string }) {
  if (!query) {
    return <>{text}</>;
  }

  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "ig");
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <HighlightMark key={index}>{part}</HighlightMark>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 12vh 16px 24px;
  background: rgba(0, 0, 0, 0.45);
`;

const DialogCard = styled.div`
  width: 100%;
  max-width: 672px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.28);
  overflow: hidden;
`;

const SearchInputRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--card-border);
  color: var(--muted-foreground);
`;

const SearchInput = styled.input`
  flex: 1;
  border: none;
  background: transparent;
  color: var(--foreground);
  font-size: 14.5px;
  font-family: inherit;
  outline: none;

  &::placeholder {
    color: var(--placeholder);
  }
`;

const EscHint = styled.kbd`
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--accent);
  font-family: var(--portal-mono);
  font-size: 11px;
  color: var(--muted-foreground);
`;

const ResultsList = styled.div`
  max-height: 60vh;
  overflow-y: auto;
  padding: 8px;
`;

const GroupLabel = styled.div`
  padding: 6px 10px 4px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--muted-foreground);
`;

const ResultItem = styled.button<{ $selected: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  padding: 8px 10px;
  border: none;
  border-radius: 8px;
  text-align: left;
  font-family: inherit;
  cursor: pointer;
  background: ${({ $selected }) =>
    $selected
      ? "color-mix(in srgb, var(--foreground) 7%, transparent)"
      : "transparent"};
  color: var(--foreground);
`;

const ResultMain = styled.div`
  min-width: 0;
  flex: 1;
`;

const ResultTitle = styled.div`
  font-size: 13.5px;
  font-weight: 500;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ResultPath = styled.div`
  margin-top: 2px;
  font-size: 12px;
  color: var(--muted-foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ResultSnippet = styled.div`
  margin-top: 3px;
  font-size: 12px;
  color: var(--muted-foreground);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const ResultHint = styled.kbd`
  flex-shrink: 0;
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--accent);
  font-family: var(--portal-mono);
  font-size: 11px;
  color: var(--muted-foreground);
`;

const EmptyMessage = styled.div`
  padding: 32px 16px;
  text-align: center;
  font-size: 13px;
  color: var(--muted-foreground);
`;

const HighlightMark = styled.mark`
  padding: 0 2px;
  border-radius: 3px;
  background: color-mix(in srgb, #facc15 45%, transparent);
  color: inherit;
`;
