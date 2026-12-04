import type { NavigationNode, ProsemirrorData } from "@shared/types";
import { ProsemirrorDataHelper } from "@shared/utils/ProsemirrorDataHelper";
import { dateToRelative } from "@shared/utils/date";

/**
 * Flattens a Knowledge Unit tree in preorder depth-first order with the unit
 * homepage itself at index 0 for prev/next navigation.
 *
 * @param unitRoot The Knowledge Unit root NavigationNode.
 * @returns Ordered list of NavigationNodes starting with unitRoot.
 */
export function flattenUnitDFS(unitRoot: NavigationNode): NavigationNode[] {
  const result: NavigationNode[] = [];

  const visit = (node: NavigationNode) => {
    result.push(node);
    for (const child of node.children ?? []) {
      visit(child);
    }
  };

  visit(unitRoot);
  return result;
}

/**
 * Returns the previous and next NavigationNodes relative to `currentId` inside
 * a Knowledge Unit tree.
 *
 * @param unitRoot The Knowledge Unit root NavigationNode.
 * @param currentId The active document ID.
 * @returns Object with optional `prev` and `next` nodes.
 */
export function getPrevNextNodes(
  unitRoot: NavigationNode,
  currentId: string
): { prev?: NavigationNode; next?: NavigationNode } {
  const flat = flattenUnitDFS(unitRoot);
  const index = flat.findIndex((item) => item.id === currentId);
  if (index === -1) {
    return {};
  }

  return {
    prev: index > 0 ? flat[index - 1] : undefined,
    next: index < flat.length - 1 ? flat[index + 1] : undefined,
  };
}

/**
 * Extracts all ancestor IDs from `unitRoot` down to `targetId` (inclusive of
 * ancestors, excluding leaf if desired) for auto-expanding the unit sidebar tree.
 *
 * @param unitRoot The Knowledge Unit root NavigationNode.
 * @param targetId The document ID to reveal.
 * @returns Array of ancestor NavigationNode IDs that contain `targetId`.
 */
export function getAncestorIdsInUnit(
  unitRoot: NavigationNode,
  targetId: string
): string[] {
  const path: string[] = [];

  const walk = (node: NavigationNode): boolean => {
    if (node.id === targetId) {
      return true;
    }

    for (const child of node.children ?? []) {
      if (walk(child)) {
        path.push(node.id);
        return true;
      }
    }
    return false;
  };

  walk(unitRoot);
  return path.reverse();
}

/**
 * Extracts a plain-text preview string from ProseMirror JSON data.
 *
 * @param data The ProseMirror document JSON.
 * @param maxLength Optional maximum character length.
 * @returns Trimmed plain-text string, or empty string if absent.
 */
export function extractPlainTextFromProsemirror(
  data?: ProsemirrorData,
  maxLength = 240
): string {
  if (!data) {
    return "";
  }

  const first = ProsemirrorDataHelper.getFirstText(data) ?? "";
  if (first.length <= maxLength) {
    return first;
  }

  return `${first.slice(0, maxLength)}…`;
}

/**
 * Formats an ISO timestamp into a concise Chinese relative time label
 * ("刚刚", "3 分钟前", etc.) matching the portal cards and meta line.
 *
 * @param isoDate ISO date string.
 * @returns Human-readable relative time label.
 */
export function formatPortalRelativeTime(isoDate?: string): string {
  if (!isoDate) {
    return "刚刚";
  }

  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) {
    return "刚刚";
  }

  return dateToRelative(parsed, { addSuffix: true });
}
