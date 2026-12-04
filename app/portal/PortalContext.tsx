import * as React from "react";
import type { BreadcrumbPart } from "./components/PortalSubbar";

export interface PortalSubbarConfig {
  visible: boolean;
  breadcrumbs: BreadcrumbPart[];
  showSidebarToggle?: boolean;
  sidebarToggleMobileOnly?: boolean;
  onToggleSidebar?: () => void;
  rightSlot?: React.ReactNode;
}

export interface PortalContextValue {
  setSubbarConfig: (config: PortalSubbarConfig) => void;
  setArticleScrollElement: (el: HTMLElement | null) => void;
  setSubbarAutoHideDocKey: (docKey: string | null) => void;
  paletteOpen: boolean;
  openPalette: (initialQuery?: string) => void;
  closePalette: () => void;
  mobileDrawerOpen: boolean;
  setMobileDrawerOpen: (open: boolean) => void;
  toggleMobileDrawer: () => void;
  closeMobileDrawer: () => void;
  getSelectedCategory: (collectionId: string) => string | undefined;
  setSelectedCategory: (collectionId: string, categoryId: string) => void;
  openShortcutsModal: () => void;
  activeDomainId: string | null;
  setActiveDomainId: (id: string | null) => void;
  paletteContextCommand?: {
    id: string;
    label: string;
    hint?: string;
    onRun: () => void;
  } | null;
  setPaletteContextCommand: (
    cmd: {
      id: string;
      label: string;
      hint?: string;
      onRun: () => void;
    } | null
  ) => void;
}

export const PortalShellContext =
  React.createContext<PortalContextValue | null>(null);

/**
 * Returns the personal portal shell context for configuring the Subbar,
 * mobile drawer, command palette, and active domain/category state.
 *
 * @returns PortalContextValue instance.
 * @throws Error if called outside PortalShell.
 */
export function usePortalShell(): PortalContextValue {
  const ctx = React.useContext(PortalShellContext);
  if (!ctx) {
    throw new Error("usePortalShell must be used within PortalShell");
  }

  return ctx;
}
