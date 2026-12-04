import { useCallback, useEffect, useMemo, useState } from "react";
import { useDocumentContext } from "~/components/DocumentContext";
import history from "~/utils/history";

export interface PortalTocHeading {
  id: string;
  title: string;
  level: 2 | 3;
}

/**
 * Tracks `h2` and `h3` headings inside the `#article` scroll container,
 * highlighting the active section with a `90px` offset and bottom `<= 4px`
 * clamp.
 *
 * @param scrollElement The `#article` DOM scroll container element.
 * @param docId Current document ID (resets active slug on change).
 * @returns Filtered headings, active heading ID, and smooth scroll handler.
 */
export function useArticleScrollSpy(
  scrollElement: HTMLElement | null,
  docId: string
): {
  headings: PortalTocHeading[];
  activeId: string | null;
  handleSelectHeading: (id: string) => void;
} {
  const { headings: rawHeadings, editor } = useDocumentContext();
  const [tracked, setTracked] = useState<{
    docId: string;
    headingId: string | null;
  }>({ docId, headingId: null });

  const headings = useMemo<PortalTocHeading[]>(
    () =>
      rawHeadings
        .filter(
          (h) => !h.inTable && (h.level === 2 || h.level === 3) && Boolean(h.id)
        )
        .map((h) => ({
          id: h.id,
          title: h.title,
          level: h.level as 2 | 3,
        })),
    [rawHeadings]
  );

  useEffect(() => {
    if (!scrollElement || headings.length === 0) {
      return;
    }

    const computeActive = () => {
      const nearBottom =
        scrollElement.scrollHeight -
          scrollElement.scrollTop -
          scrollElement.clientHeight <=
        4;
      if (nearBottom) {
        setTracked({
          docId,
          headingId: headings[headings.length - 1].id,
        });
        return;
      }

      const containerTop = scrollElement.getBoundingClientRect().top;
      let currentId = headings[0].id;

      for (const heading of headings) {
        const el =
          scrollElement.querySelector<HTMLElement>(
            `#${CSS.escape(heading.id)}`
          ) ?? document.getElementById(heading.id);
        if (!el) {
          continue;
        }

        const topOffset = el.getBoundingClientRect().top - containerTop;
        if (topOffset <= 90) {
          currentId = heading.id;
        } else {
          break;
        }
      }

      setTracked({ docId, headingId: currentId });
    };

    computeActive();
    scrollElement.addEventListener("scroll", computeActive, { passive: true });
    return () => {
      scrollElement.removeEventListener("scroll", computeActive);
    };
  }, [docId, headings, scrollElement]);

  const handleSelectHeading = useCallback(
    (id: string) => {
      setTracked({ docId, headingId: id });
      history.replace({
        pathname: history.location.pathname,
        search: history.location.search,
        hash: `#${id}`,
      });

      const target =
        scrollElement?.querySelector<HTMLElement>(`#${CSS.escape(id)}`) ??
        document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }

      void editor?.scrollToAnchor(`#${id}`);
    },
    [docId, editor, scrollElement]
  );

  const activeId =
    tracked.docId === docId &&
    tracked.headingId &&
    headings.some((h) => h.id === tracked.headingId)
      ? tracked.headingId
      : (headings[0]?.id ?? null);

  return { headings, activeId, handleSelectHeading };
}
