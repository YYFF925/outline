import { observer } from "mobx-react";
import * as React from "react";
import styled from "styled-components";
import { Theme } from "~/stores/UiStore";
import useStores from "~/hooks/useStores";
import {
  PortalShellContext,
  type PortalContextValue,
  type PortalSubbarConfig,
} from "./PortalContext";
import { PortalCommandPalette } from "./components/PortalCommandPalette";
import { PortalSubbar } from "./components/PortalSubbar";
import { PortalTopbar } from "./components/PortalTopbar";
import { usePortalShortcuts } from "./hooks/usePortalShortcuts";
import { useSubbarAutoHide } from "./hooks/useSubbarAutoHide";
import { ShortcutsModal } from "./modals/ShortcutsModal";
import { PortalThemeStyle } from "./styles/PortalThemeStyle";

interface PortalShellProps {
  children: React.ReactNode;
}

const DEFAULT_SUBBAR_CONFIG: PortalSubbarConfig = {
  visible: false,
  breadcrumbs: [],
};

/**
 * Full-viewport personal portal shell (`#portal-app`) providing the Topbar,
 * context Subbar, global `⌘K` command palette, keyboard shortcuts, and mobile
 * drawer state across all authenticated portal scenes.
 *
 * @param props Active route scene children.
 * @returns PortalShell component.
 */
export const PortalShell = observer(function PortalShell({
  children,
}: PortalShellProps) {
  const { ui, collections, documents, stars } = useStores();
  const [subbarConfig, setSubbarConfig] = React.useState<PortalSubbarConfig>(
    DEFAULT_SUBBAR_CONFIG
  );
  const [articleScrollEl, setArticleScrollEl] =
    React.useState<HTMLElement | null>(null);
  const [subbarAutoHideDocKey, setSubbarAutoHideDocKey] = React.useState<
    string | null
  >(null);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [paletteInitialQuery, setPaletteInitialQuery] = React.useState("");
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);
  const [activeDomainId, setActiveDomainId] = React.useState<string | null>(
    null
  );
  const [paletteContextCommand, setPaletteContextCommand] =
    React.useState<PortalContextValue["paletteContextCommand"]>(null);
  const selectedCategoryMapRef = React.useRef<Map<string, string>>(new Map());

  const isDark = ui.resolvedTheme === Theme.Dark;

  const hiddenByScroll = useSubbarAutoHide({
    enabled: Boolean(subbarAutoHideDocKey),
    scrollElement: articleScrollEl,
    docKey: subbarAutoHideDocKey ?? "",
  });

  // Pre-hydrate sidebar/topbar counts, collection trees, and home lists silently on shell mount.
  React.useEffect(() => {
    void Promise.allSettled([
      collections.fetchAll
        .ifNeeded()
        .then(() =>
          Promise.allSettled(
            collections.allActive.map((col) => col.fetchDocuments())
          )
        ),
      documents.fetchRecentlyViewed({ limit: 8 }),
      documents.fetchRecentlyUpdated({ limit: 8 }),
      documents.fetchDrafts({ limit: 25 }),
      documents.fetchArchived({ limit: 25 }),
      documents.fetchDeleted({ limit: 25 }),
      stars.fetchPage({ limit: 50 }),
    ]);
  }, [collections, documents, stars]);

  // Automatically close the mobile drawer when the viewport widens to desktop.
  React.useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setMobileDrawerOpen(false);
      }
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const openPalette = React.useCallback((initialQuery = "") => {
    setPaletteInitialQuery(initialQuery);
    setPaletteOpen(true);
  }, []);

  const closePalette = React.useCallback(() => {
    setPaletteOpen(false);
  }, []);

  const toggleMobileDrawer = React.useCallback(() => {
    setMobileDrawerOpen((prev) => !prev);
  }, []);

  const closeMobileDrawer = React.useCallback(() => {
    setMobileDrawerOpen(false);
  }, []);

  const handleToggleSidebarShortcut = React.useCallback(() => {
    if (window.innerWidth < 768) {
      setMobileDrawerOpen((prev) => !prev);
      return;
    }

    ui.toggleCollapsedSidebar();
  }, [ui]);

  const handleEscape = React.useCallback(() => {
    if (mobileDrawerOpen) {
      setMobileDrawerOpen(false);
      return true;
    }

    if (shortcutsOpen) {
      setShortcutsOpen(false);
      return true;
    }

    if (paletteOpen) {
      setPaletteOpen(false);
      return true;
    }

    return false;
  }, [mobileDrawerOpen, paletteOpen, shortcutsOpen]);

  usePortalShortcuts({
    onTogglePalette: () => {
      setPaletteInitialQuery("");
      setPaletteOpen((prev) => !prev);
    },
    onToggleSidebar: handleToggleSidebarShortcut,
    onOpenShortcuts: () => setShortcutsOpen(true),
    onEscape: handleEscape,
  });

  const getSelectedCategory = React.useCallback(
    (collectionId: string) => selectedCategoryMapRef.current.get(collectionId),
    []
  );

  const setSelectedCategory = React.useCallback(
    (collectionId: string, categoryId: string) => {
      selectedCategoryMapRef.current.set(collectionId, categoryId);
    },
    []
  );

  const openShortcutsModal = React.useCallback(() => {
    setShortcutsOpen(true);
  }, []);

  const contextValue: PortalContextValue = React.useMemo(
    () => ({
      setSubbarConfig,
      setArticleScrollElement: setArticleScrollEl,
      setSubbarAutoHideDocKey,
      paletteOpen,
      openPalette,
      closePalette,
      mobileDrawerOpen,
      setMobileDrawerOpen,
      toggleMobileDrawer,
      closeMobileDrawer,
      getSelectedCategory,
      setSelectedCategory,
      openShortcutsModal,
      activeDomainId,
      setActiveDomainId,
      paletteContextCommand,
      setPaletteContextCommand,
    }),
    [
      activeDomainId,
      closeMobileDrawer,
      closePalette,
      getSelectedCategory,
      mobileDrawerOpen,
      openPalette,
      openShortcutsModal,
      paletteContextCommand,
      paletteOpen,
      setSelectedCategory,
      toggleMobileDrawer,
    ]
  );

  return (
    <PortalShellContext.Provider value={contextValue}>
      <PortalThemeStyle isDark={isDark} />
      <div id="portal-app">
        <PortalTopbar />
        <PortalSubbar
          visible={subbarConfig.visible}
          hiddenByScroll={hiddenByScroll}
          breadcrumbs={subbarConfig.breadcrumbs}
          showSidebarToggle={subbarConfig.showSidebarToggle}
          sidebarToggleMobileOnly={subbarConfig.sidebarToggleMobileOnly}
          onToggleSidebar={subbarConfig.onToggleSidebar}
          rightSlot={subbarConfig.rightSlot}
        />
        <Workspace id="portal-workspace">{children}</Workspace>
      </div>
      <PortalCommandPalette
        open={paletteOpen}
        initialQuery={paletteInitialQuery}
        onClose={closePalette}
      />
      <ShortcutsModal open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </PortalShellContext.Provider>
  );
});

const Workspace = styled.main`
  flex: 1;
  display: flex;
  min-height: 0;
  min-width: 0;
  position: relative;
  overflow: hidden;
`;
