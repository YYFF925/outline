import {
  IconType,
  type NavigationNode,
  type ProsemirrorData,
} from "@shared/types";
import { determineIconType } from "@shared/utils/icon";
import { extractPlainTextFromProsemirror } from "./tree";

export const VIRTUAL_DEFAULT_CATEGORY_ID = "__virtual_default__";

export const VIRTUAL_DEFAULT_CATEGORY_TITLE = "默认";

/**
 * Resolves a safe displayable Emoji icon for a Domain (Collection), falling
 * back when the persisted Outline icon is empty, an SVG icon name, or a custom
 * attachment UUID.
 *
 * @param icon Raw persisted `collection.icon` value.
 * @param fallback Fallback Emoji string when `icon` is not an Emoji.
 * @return emoji string safe to render directly as text.
 */
export function getPortalDomainIcon(
  icon?: string | null,
  fallback = "📁"
): string {
  const trimmed = icon?.trim();
  if (!trimmed) {
    return fallback;
  }

  return determineIconType(trimmed) === IconType.Emoji ? trimmed : fallback;
}

export interface PortalDocLike {
  id: string;
  title: string;
  url?: string;
  path?: string;
  summary?: string | null;
  data?: ProsemirrorData;
  isEmpty?: boolean;
  isDraft?: boolean;
  isArchived?: boolean;
  isDeleted?: boolean;
  collectionId?: string | null;
  parentDocumentId?: string | null;
  updatedAt?: string;
}

export interface PortalCollectionLike {
  id: string;
  name: string;
  url?: string;
  path?: string;
  icon?: string | null;
  description?: string | null;
  sortedDocuments?: NavigationNode[];
  documents?: NavigationNode[];
  pathToDocument: (documentId: string) => NavigationNode[];
}

export interface PortalUnitNode {
  node: NavigationNode;
  document?: PortalDocLike;
}

export interface PortalCategory {
  id: string;
  title: string;
  description: string;
  isVirtual: boolean;
  node?: NavigationNode;
  document?: PortalDocLike;
  units: PortalUnitNode[];
}

export type ResolvedDocumentContext<
  TDoc extends PortalDocLike = PortalDocLike,
  TCol extends PortalCollectionLike = PortalCollectionLike,
> =
  | { kind: "orphan-draft"; document: TDoc }
  | {
      kind: "assigned-draft";
      document: TDoc;
      collection: TCol;
      unitRoot?: NavigationNode;
      category?: PortalCategory;
    }
  | {
      kind: "category";
      document: TDoc;
      collection: TCol;
      category: PortalCategory;
    }
  | {
      kind: "unit-home" | "unit-doc";
      document: TDoc;
      collection: TCol;
      category: PortalCategory;
      unitRoot: NavigationNode;
      ancestors: NavigationNode[];
      siblings: NavigationNode[];
      isFlatUnit: boolean;
    };

/**
 * Resolves the display description of a Category document, preferring its
 * independent `summary` field and falling back to plain-text body for legacy
 * categories that carry prose content.
 *
 * @param doc The Category document model, if loaded.
 * @returns Trimmed description string (empty if none).
 */
export function getCategoryDescription(doc?: PortalDocLike): string {
  if (!doc) {
    return "";
  }

  const summary = doc.summary?.trim();
  if (summary) {
    return summary;
  }

  if (doc.isEmpty === false && doc.data) {
    return extractPlainTextFromProsemirror(doc.data, 280);
  }

  return "";
}

/**
 * Classifies top-level NavigationNodes of a collection into Real Categories
 * (`children.length > 0 || doc.isEmpty`) and a synthetic Virtual "默认"
 * Category collecting childless non-empty flat root documents (FR-006).
 *
 * @param rootNodes Ordered depth-1 NavigationNodes of a collection.
 * @param docsById Map of loaded documents keyed by ID.
 * @returns Ordered categories list and optional virtualDefault reference.
 */
export function classifyCollectionRoots(
  rootNodes: NavigationNode[],
  docsById: ReadonlyMap<string, PortalDocLike>
): {
  categories: PortalCategory[];
  virtualDefault: PortalCategory | null;
} {
  const realCategories: PortalCategory[] = [];
  const flatUnits: PortalUnitNode[] = [];

  for (const node of rootNodes) {
    const doc = docsById.get(node.id);
    const hasChildren = (node.children?.length ?? 0) > 0;
    const isFlatUnit =
      !hasChildren && doc !== undefined && doc.isEmpty === false;

    if (isFlatUnit) {
      flatUnits.push({ node, document: doc });
      continue;
    }

    const units: PortalUnitNode[] = (node.children ?? []).map((child) => ({
      node: child,
      document: docsById.get(child.id),
    }));

    realCategories.push({
      id: node.id,
      title: doc?.title ?? node.title,
      description: getCategoryDescription(doc),
      isVirtual: false,
      node,
      document: doc,
      units,
    });
  }

  let virtualDefault: PortalCategory | null = null;
  if (flatUnits.length > 0) {
    virtualDefault = {
      id: VIRTUAL_DEFAULT_CATEGORY_ID,
      title: VIRTUAL_DEFAULT_CATEGORY_TITLE,
      description: "",
      isVirtual: true,
      units: flatUnits,
    };
    realCategories.push(virtualDefault);
  }

  return {
    categories: realCategories,
    virtualDefault,
  };
}

/**
 * Builds the URL path to a collection browse view optionally pre-selecting a
 * specific category.
 *
 * @param collection Collection object with `path` or `url`.
 * @param categoryId Optional category ID (real or virtual).
 * @returns Route path string.
 */
export function collectionCategoryPath(
  collection: Pick<PortalCollectionLike, "path" | "url">,
  categoryId?: string
): string {
  const base = collection.path ?? collection.url ?? "";
  if (!categoryId) {
    return base;
  }

  const params = new URLSearchParams({ category: categoryId });
  return `${base}?${params.toString()}`;
}

/**
 * Resolves a document into its exact 4-tier portal role and surrounding
 * hierarchy context (drafts, category, unit-home, or internal unit-doc).
 *
 * @param document Target document to resolve.
 * @param collection Parent collection (if assigned and loaded).
 * @param docsById Map of loaded documents keyed by ID.
 * @returns Discriminated context for view rendering and routing.
 */
export function resolveDocumentTier<
  TDoc extends PortalDocLike,
  TCol extends PortalCollectionLike,
>(
  document: TDoc,
  collection: TCol | undefined,
  docsById: ReadonlyMap<string, PortalDocLike>
): ResolvedDocumentContext<TDoc, TCol> {
  if (document.isDraft || !collection) {
    if (!document.collectionId || !collection) {
      return { kind: "orphan-draft", document };
    }

    const rootNodes = collection.sortedDocuments ?? collection.documents ?? [];
    const { categories } = classifyCollectionRoots(rootNodes, docsById);
    const parentId = document.parentDocumentId;
    if (parentId) {
      const parentPath = collection.pathToDocument(parentId);
      if (parentPath.length >= 2) {
        const cat = categories.find((c) => c.id === parentPath[0].id);
        return {
          kind: "assigned-draft",
          document,
          collection,
          category: cat,
          unitRoot: parentPath[1],
        };
      }
      if (parentPath.length === 1) {
        const flatCat = categories.find((c) => c.isVirtual);
        const isFlat = flatCat?.units.some(
          (u) => u.node.id === parentPath[0].id
        );
        if (isFlat && flatCat) {
          return {
            kind: "assigned-draft",
            document,
            collection,
            category: flatCat,
            unitRoot: parentPath[0],
          };
        }
      }
    }

    return { kind: "assigned-draft", document, collection };
  }

  const rootNodes = collection.sortedDocuments ?? collection.documents ?? [];
  const { categories, virtualDefault } = classifyCollectionRoots(
    rootNodes,
    docsById
  );
  const path = collection.pathToDocument(document.id);

  if (path.length === 1) {
    const rootNode = path[0];
    if (
      virtualDefault &&
      virtualDefault.units.some((u) => u.node.id === rootNode.id)
    ) {
      const siblings = virtualDefault.units
        .map((u) => u.node)
        .filter((n) => n.id !== rootNode.id);

      return {
        kind: "unit-home",
        document,
        collection,
        category: virtualDefault,
        unitRoot: rootNode,
        ancestors: [],
        siblings,
        isFlatUnit: true,
      };
    }

    const category = categories.find((c) => c.id === rootNode.id) ?? {
      id: rootNode.id,
      title: document.title,
      description: getCategoryDescription(document),
      isVirtual: false,
      node: rootNode,
      document,
      units: [],
    };

    return {
      kind: "category",
      document,
      collection,
      category,
    };
  }

  if (path.length >= 2) {
    const categoryNode = path[0];
    const unitRoot = path[1];
    const category = categories.find((c) => c.id === categoryNode.id) ?? {
      id: categoryNode.id,
      title: categoryNode.title,
      description: getCategoryDescription(docsById.get(categoryNode.id)),
      isVirtual: false,
      node: categoryNode,
      units: (categoryNode.children ?? []).map((child) => ({
        node: child,
        document: docsById.get(child.id),
      })),
    };
    const siblings = category.units
      .map((u) => u.node)
      .filter((n) => n.id !== unitRoot.id);

    return {
      kind: path.length === 2 ? "unit-home" : "unit-doc",
      document,
      collection,
      category,
      unitRoot,
      ancestors: path.slice(2, -1),
      siblings,
      isFlatUnit: false,
    };
  }

  // Fallback for archived/deleted documents no longer in collection tree
  return { kind: "orphan-draft", document };
}

/**
 * Resolves the canonical target URL for any document entry point according to
 * FR-014 (depth-1 Categories route to the collection browse view with that
 * category selected; Units and internal documents route to their document URL).
 *
 * @param document Target document.
 * @param collection Parent collection if available.
 * @param docsById Map of loaded documents keyed by ID.
 * @returns Target route string.
 */
export function resolveDocumentRoute(
  document: PortalDocLike,
  collection: PortalCollectionLike | undefined,
  docsById: ReadonlyMap<string, PortalDocLike>
): string {
  const fallback = document.path ?? document.url ?? "/";
  if (!collection) {
    return fallback;
  }

  const resolved = resolveDocumentTier(document, collection, docsById);
  if (resolved.kind === "category") {
    return collectionCategoryPath(collection, resolved.category.id);
  }

  return fallback;
}
