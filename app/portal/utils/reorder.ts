import fractionalIndex from "fractional-index";
import { ProsemirrorDataHelper } from "@shared/utils/ProsemirrorDataHelper";
import type { ProsemirrorData } from "@shared/types";
import {
  VIRTUAL_DEFAULT_CATEGORY_TITLE,
  type PortalCategory,
} from "./hierarchy";

/**
 * Computes the collection index between the neighbors at a domain's drop position.
 *
 * @param domains the visible domains in their current order.
 * @param movingId the domain being dragged.
 * @param overId the domain at the intended final position.
 * @returns the new index, or undefined for an unchanged or outdated drop.
 */
export function getDomainMoveIndex(
  domains: readonly { id: string; index: string }[],
  movingId: string,
  overId: string
): string | undefined {
  const from = domains.findIndex((domain) => domain.id === movingId);
  const to = domains.findIndex((domain) => domain.id === overId);
  if (from < 0 || to < 0 || from === to) {
    return undefined;
  }

  const next = from < to ? to + 1 : to;
  return fractionalIndex(
    domains[next - 1]?.index ?? null,
    domains[next]?.index ?? null
  );
}

/**
 * Converts a client-side `(fromIndex, toIndex)` reorder pair into the index
 * expected by `POST /api/documents.move` (`server/commands/documentMover.ts:81-87`),
 * which subtracts 1 when `fromIndex < index` within the same parent.
 *
 * @param fromIndex Original zero-based index in the sibling array.
 * @param toIndex Desired final zero-based index in the sibling array.
 * @returns Index argument to send to `documents.move`.
 */
export function computeReorderApiIndex(
  fromIndex: number,
  toIndex: number
): number {
  if (fromIndex < toIndex) {
    return toIndex + 1;
  }

  return toIndex;
}

export interface SortableCollectionAdapter {
  sort?: { field: string; direction: string };
  save: (fields: {
    sort: { field: "index" | "title"; direction: "asc" | "desc" };
  }) => Promise<unknown>;
}

/**
 * Ensures the collection uses manual `index` ordering before/after a sibling
 * drag reorder so custom order persists across reloads.
 *
 * @param collection Collection adapter supporting `sort` and `save`.
 */
export async function ensureCollectionIndexSort(
  collection: SortableCollectionAdapter
): Promise<void> {
  if (collection.sort?.field === "index") {
    return;
  }

  await collection.save({
    sort: { field: "index", direction: "asc" },
  });
}

export interface PromotionDocHandle {
  id: string;
  save: (fields: { summary?: string | null }) => Promise<unknown>;
}

export interface PromotionServices<TDoc extends PromotionDocHandle> {
  createDocument: (params: {
    title: string;
    collectionId: string;
    parentDocumentId?: string;
    data: ProsemirrorData;
    fullWidth?: boolean;
  }) => Promise<TDoc>;
  moveDocument: (params: {
    documentId: string;
    collectionId: string;
    parentDocumentId: string;
  }) => Promise<unknown>;
}

/**
 * Promotes a synthetic Virtual "默认" Category to a persisted depth-1 "默认"
 * Category document on Knowledge Unit creation, creates the new unit under it,
 * and migrates any remaining flat root documents under the new real Category.
 *
 * @param params Promotion inputs and store callbacks.
 * @returns Newly created Knowledge Unit document and real Category ID.
 */
export async function promoteVirtualDefaultCategory<
  TDoc extends PromotionDocHandle,
>(params: {
  collectionId: string;
  unitTitle: string;
  unitSummary?: string | null;
  fullWidth?: boolean;
  existingCategories: PortalCategory[];
  services: PromotionServices<TDoc>;
}): Promise<{
  categoryId: string;
  unitDocument: TDoc;
  migrationErrors: number;
}> {
  const {
    collectionId,
    unitTitle,
    unitSummary,
    fullWidth,
    existingCategories,
    services,
  } = params;

  const existingRealDefault = existingCategories.find(
    (cat) => !cat.isVirtual && cat.title === VIRTUAL_DEFAULT_CATEGORY_TITLE
  );

  let categoryId = existingRealDefault?.id;
  if (!categoryId) {
    const createdCat = await services.createDocument({
      title: VIRTUAL_DEFAULT_CATEGORY_TITLE,
      collectionId,
      data: ProsemirrorDataHelper.getEmpty(),
    });
    categoryId = createdCat.id;
  }

  const unitDocument = await services.createDocument({
    title: unitTitle.trim(),
    collectionId,
    parentDocumentId: categoryId,
    data: ProsemirrorDataHelper.getEmpty(),
    fullWidth,
  });

  const trimmedSummary = unitSummary?.trim();
  if (trimmedSummary) {
    await unitDocument.save({ summary: trimmedSummary });
  }

  const virtualCategory = existingCategories.find((cat) => cat.isVirtual);
  let migrationErrors = 0;

  for (const flatUnit of virtualCategory?.units ?? []) {
    try {
      await services.moveDocument({
        documentId: flatUnit.node.id,
        collectionId,
        parentDocumentId: categoryId,
      });
    } catch {
      migrationErrors += 1;
    }
  }

  return {
    categoryId,
    unitDocument,
    migrationErrors,
  };
}
