import { useEffect, useRef, useState } from "react";

interface UseSubbarAutoHideOptions {
  enabled: boolean;
  scrollElement: HTMLElement | null;
  docKey: string;
}

/**
 * Automatically hides the portal Subbar when scrolling down past 120px in
 * reading/draft stages and reveals it when scrolling back up.
 *
 * @param options Controls enablement, scroll container element, and doc reset key.
 * @returns Whether the Subbar should currently be hidden.
 */
export function useSubbarAutoHide({
  enabled,
  scrollElement,
  docKey,
}: UseSubbarAutoHideOptions): boolean {
  const [hiddenDocKey, setHiddenDocKey] = useState<string | null>(null);
  const lastScrollTopRef = useRef(0);

  useEffect(() => {
    lastScrollTopRef.current = scrollElement?.scrollTop ?? 0;
  }, [docKey, enabled, scrollElement]);

  useEffect(() => {
    if (!enabled || !scrollElement) {
      return;
    }

    const handleScroll = () => {
      const current = scrollElement.scrollTop;
      const last = lastScrollTopRef.current;

      if (current > last + 6 && current > 120) {
        setHiddenDocKey(docKey);
        lastScrollTopRef.current = current;
      } else if (current < last - 6) {
        setHiddenDocKey(null);
        lastScrollTopRef.current = current;
      }
    };

    scrollElement.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      scrollElement.removeEventListener("scroll", handleScroll);
    };
  }, [docKey, enabled, scrollElement]);

  return enabled && hiddenDocKey === docKey;
}
