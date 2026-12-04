import { useEffect } from "react";
import isTextInput from "~/utils/isTextInput";

interface UsePortalShortcutsOptions {
  onTogglePalette: () => void;
  onToggleSidebar: () => void;
  onOpenShortcuts: () => void;
  onEscape?: () => boolean;
}

/**
 * Registers global portal keyboard shortcuts (`⌘K`/`Ctrl+K`, `Ctrl+.`/`⌘+.`,
 * `?`, and `Esc`) respecting text input focus and IME composition.
 *
 * @param options Shortcut handlers.
 */
export function usePortalShortcuts({
  onTogglePalette,
  onToggleSidebar,
  onOpenShortcuts,
  onEscape,
}: UsePortalShortcutsOptions): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) {
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        event.stopPropagation();
        onTogglePalette();
        return;
      }

      if ((event.metaKey || event.ctrlKey) && event.key === ".") {
        event.preventDefault();
        event.stopPropagation();
        onToggleSidebar();
        return;
      }

      if (event.key === "Escape") {
        if (onEscape?.()) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }

      if (
        event.key === "?" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !(event.target instanceof Element && isTextInput(event.target))
      ) {
        event.preventDefault();
        onOpenShortcuts();
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [onEscape, onOpenShortcuts, onTogglePalette, onToggleSidebar]);
}
