import { observer } from "mobx-react";
import * as React from "react";
import { toast } from "sonner";
import styled from "styled-components";
import type Collection from "~/models/Collection";
import { Theme } from "~/stores/UiStore";
import useStores from "~/hooks/useStores";
import history from "~/utils/history";
import {
  archivePath,
  draftsPath,
  homePath,
  settingsPath,
  trashPath,
} from "~/utils/routeHelpers";
import { usePortalShell } from "../PortalContext";
import { ConfirmDeleteModal } from "../modals/ConfirmDeleteModal";
import { DomainFormModal } from "../modals/DomainFormModal";
import { getPortalDomainIcon } from "../utils/hierarchy";
import {
  PortalContextMenu,
  PortalDropdownMenu,
  type PortalMenuItem,
} from "./PortalContextMenus";
import { PlusIcon, SearchIcon } from "./PortalIcons";

/**
 * Persistent `48px` top navigation bar (`Fei Wiki` brand, horizontally
 * scrollable Domain chips with right-click management and `+`, responsive
 * `⌘K` search button, and avatar dropdown with live counts).
 */
export const PortalTopbar = observer(function PortalTopbar() {
  const { collections, documents, auth, ui } = useStores();
  const portal = usePortalShell();
  const [domainModalOpen, setDomainModalOpen] = React.useState(false);
  const [editingDomain, setEditingDomain] = React.useState<
    Collection | undefined
  >(undefined);
  const [deletingDomain, setDeletingDomain] = React.useState<
    Collection | undefined
  >(undefined);

  const isDark = ui.resolvedTheme === Theme.Dark;
  const user = auth.user;
  const displayName = user?.name?.trim() || "Fei";
  const initial = displayName.charAt(0).toUpperCase();

  const draftsCount = documents.totalDrafts;
  const archivedCount = documents.archived.length;
  const trashCount = documents.deleted({}).length;

  const handleBrandClick = () => {
    portal.closeMobileDrawer();
    history.push(homePath());
  };

  const handleSelectDomain = (collection: Collection) => {
    portal.closeMobileDrawer();
    const remembered = portal.getSelectedCategory(collection.id);
    const target = remembered
      ? `${collection.path}?category=${encodeURIComponent(remembered)}`
      : collection.path;
    history.push(target);
  };

  const handleOpenCreateDomain = () => {
    setEditingDomain(undefined);
    setDomainModalOpen(true);
  };

  const handleRequestDeleteDomain = async (collection: Collection) => {
    await collection.fetchDocuments();
    const treeCount = collection.documents?.length ?? 0;
    const storeCount = documents.inCollection(collection.id).length;
    if (treeCount > 0 || storeCount > 0) {
      toast.error("领域下还有分类，请先移走或删除");
      return;
    }

    setDeletingDomain(collection);
  };

  const handleConfirmDeleteDomain = async () => {
    if (!deletingDomain) {
      return;
    }

    try {
      const deletingId = deletingDomain.id;
      await collections.delete(deletingDomain);
      toast.success("已删除领域");
      if (portal.activeDomainId === deletingId) {
        history.push(homePath());
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "无法删除该领域（可能是最后一个领域或权限受限）"
      );
    }
  };

  const avatarItems: PortalMenuItem[] = [
    {
      id: "drafts",
      label: "草稿箱",
      hint: draftsCount,
      onSelect: () => history.push(draftsPath()),
    },
    {
      id: "archive",
      label: "归档",
      hint: archivedCount,
      onSelect: () => history.push(archivePath()),
    },
    {
      id: "trash",
      label: "回收站",
      hint: trashCount,
      onSelect: () => history.push(trashPath()),
    },
    { id: "sep-1", type: "separator" },
    {
      id: "theme",
      label: "深色模式",
      checked: isDark,
      onSelect: () => ui.setTheme(isDark ? Theme.Light : Theme.Dark),
    },
    {
      id: "shortcuts",
      label: "键盘快捷键",
      hint: "?",
      onSelect: () => portal.openShortcutsModal(),
    },
    {
      id: "settings",
      label: "设置",
      onSelect: () => history.push(settingsPath()),
    },
  ];

  return (
    <TopbarRoot>
      <LeftSection>
        <BrandButton type="button" onClick={handleBrandClick}>
          <BrandMark>F</BrandMark>
          <BrandName>Fei Wiki</BrandName>
        </BrandButton>
        <Divider />
        <DomainNav className="portal-chip-scroll" aria-label="知识领域">
          {collections.allActive.map((col) => {
            const isActive = portal.activeDomainId === col.id;
            const domainMenu: PortalMenuItem[] = [
              {
                id: "edit-domain",
                label: "编辑领域",
                onSelect: () => {
                  setEditingDomain(col);
                  setDomainModalOpen(true);
                },
              },
              { id: "sep-domain", type: "separator" },
              {
                id: "delete-domain",
                label: "删除领域",
                danger: true,
                onSelect: () => {
                  void handleRequestDeleteDomain(col);
                },
              },
            ];

            return (
              <PortalContextMenu key={col.id} items={domainMenu}>
                <DomainChip
                  type="button"
                  $active={isActive}
                  onClick={() => handleSelectDomain(col)}
                >
                  <DomainEmoji>{getPortalDomainIcon(col.icon)}</DomainEmoji>
                  <DomainLabel>{col.name}</DomainLabel>
                </DomainChip>
              </PortalContextMenu>
            );
          })}
          <AddDomainButton
            type="button"
            onClick={handleOpenCreateDomain}
            title="新建领域"
            aria-label="新建领域"
          >
            <PlusIcon size={13} />
          </AddDomainButton>
        </DomainNav>
      </LeftSection>

      <RightSection>
        <SearchTrigger
          type="button"
          onClick={() => portal.openPalette()}
          title="搜索与命令 (⌘K)"
        >
          <SearchTriggerLeft>
            <SearchIcon size={14} />
            <SearchLabel>搜索</SearchLabel>
          </SearchTriggerLeft>
          <SearchKbd>⌘K</SearchKbd>
        </SearchTrigger>

        <PortalDropdownMenu
          items={avatarItems}
          trigger={
            <AvatarButton
              type="button"
              title={displayName}
              aria-label="个人菜单"
            >
              {initial}
            </AvatarButton>
          }
        />
      </RightSection>

      <DomainFormModal
        open={domainModalOpen}
        onOpenChange={setDomainModalOpen}
        collection={editingDomain}
        onSaved={(saved) => {
          if (!editingDomain) {
            history.push(saved.path);
          }
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingDomain)}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingDomain(undefined);
          }
        }}
        title="删除领域"
        description={`确定删除领域「${deletingDomain?.name ?? ""}」吗？`}
        onConfirm={handleConfirmDeleteDomain}
      />
    </TopbarRoot>
  );
});

const TopbarRoot = styled.header`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 48px;
  padding: 0 12px;
  background: var(--card);
  border-bottom: 1px solid var(--border);

  @media (min-width: 640px) {
    gap: 12px;
  }
`;

const LeftSection = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
`;

const BrandButton = styled.button`
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--foreground);
  cursor: pointer;

  &:hover {
    background: color-mix(in srgb, var(--foreground) 5%, transparent);
  }
`;

const BrandMark = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  background: var(--primary);
  color: var(--primary-foreground);
  font-size: 13px;
  font-weight: 700;
`;

const BrandName = styled.span`
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
  white-space: nowrap;
`;

const Divider = styled.span`
  flex-shrink: 0;
  width: 1px;
  height: 16px;
  margin: 0 2px;
  background: var(--border);
`;

const DomainNav = styled.nav`
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  overflow-x: auto;
`;

const DomainChip = styled.button<{ $active: boolean }>`
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border: none;
  border-radius: 6px;
  font-size: 13px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  background: ${({ $active }) =>
    $active
      ? "color-mix(in srgb, var(--foreground) 8%, transparent)"
      : "transparent"};
  color: ${({ $active }) =>
    $active ? "var(--foreground)" : "var(--muted-foreground)"};

  &:hover {
    background: color-mix(
      in srgb,
      var(--foreground) ${({ $active }) => ($active ? "8%" : "5%")},
      transparent
    );
    color: var(--foreground);
  }
`;

const DomainEmoji = styled.span`
  font-size: 13.5px;
  line-height: 1;
`;

const DomainLabel = styled.span`
  white-space: nowrap;
`;

const AddDomainButton = styled.button`
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  margin-left: 2px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--muted-foreground);
  cursor: pointer;

  &:hover {
    background: color-mix(in srgb, var(--foreground) 7%, transparent);
    color: var(--foreground);
  }
`;

const RightSection = styled.div`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 8px;
`;

const SearchTrigger = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  height: 32px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--background);
  color: var(--muted-foreground);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;

  &:hover {
    border-color: color-mix(in srgb, var(--primary) 40%, var(--border));
    color: var(--foreground);
  }

  @media (min-width: 640px) {
    width: 176px;
    padding: 0 10px;
  }

  @media (min-width: 768px) {
    width: 224px;
  }
`;

const SearchTriggerLeft = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
`;

const SearchLabel = styled.span`
  display: none;
  @media (min-width: 640px) {
    display: inline;
  }
`;

const SearchKbd = styled.kbd`
  display: none;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--accent);
  font-family: var(--portal-mono);
  font-size: 11px;
  color: var(--muted-foreground);

  @media (min-width: 640px) {
    display: inline;
  }
`;

const AvatarButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 9999px;
  background: var(--primary);
  color: var(--primary-foreground);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    opacity: 0.92;
  }
`;
