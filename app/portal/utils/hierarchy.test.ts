import type { NavigationNode, ProsemirrorData } from "@shared/types";
import { ProsemirrorDataHelper } from "@shared/utils/ProsemirrorDataHelper";
import {
  VIRTUAL_DEFAULT_CATEGORY_ID,
  VIRTUAL_DEFAULT_CATEGORY_TITLE,
  classifyCollectionRoots,
  getCategoryDescription,
  resolveDocumentRoute,
  resolveDocumentTier,
  type PortalCollectionLike,
  type PortalDocLike,
} from "./hierarchy";
import {
  computeReorderApiIndex,
  ensureCollectionIndexSort,
  getDomainMoveIndex,
  promoteVirtualDefaultCategory,
} from "./reorder";
import { flattenUnitDFS, getAncestorIdsInUnit, getPrevNextNodes } from "./tree";

const nonEmptyData: ProsemirrorData = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [{ type: "text", text: "Hello unit body" }],
    },
  ],
};

function makeNode(
  id: string,
  title: string,
  children: NavigationNode[] = []
): NavigationNode {
  return {
    id,
    title,
    url: `/doc/${id}`,
    children,
  };
}

function makeCollection(
  id: string,
  rootNodes: NavigationNode[]
): PortalCollectionLike {
  const findPath = (
    nodes: NavigationNode[],
    targetId: string,
    trail: NavigationNode[]
  ): NavigationNode[] => {
    for (const node of nodes) {
      const nextTrail = [...trail, node];
      if (node.id === targetId) {
        return nextTrail;
      }
      const found = findPath(node.children ?? [], targetId, nextTrail);
      if (found.length > 0) {
        return found;
      }
    }
    return [];
  };

  return {
    id,
    name: "Domain",
    path: `/collection/${id}`,
    sortedDocuments: rootNodes,
    pathToDocument: (docId) => findPath(rootNodes, docId, []),
  };
}

describe("portal hierarchy & tree utilities", () => {
  it("classifies empty categories, categories with children, and flat units into virtual 默认", () => {
    const emptyCatNode = makeNode("cat-empty", "Empty Category");
    const realCatNode = makeNode("cat-real", "Real Category", [
      makeNode("unit-1", "Unit 1", [makeNode("doc-1", "Doc 1")]),
    ]);
    const flatUnitNode = makeNode("flat-1", "Flat Legacy Doc");

    const docsById = new Map<string, PortalDocLike>([
      [
        "cat-empty",
        {
          id: "cat-empty",
          title: "Empty Category",
          summary: "Category summary",
          isEmpty: true,
          data: ProsemirrorDataHelper.getEmpty(),
        },
      ],
      [
        "cat-real",
        {
          id: "cat-real",
          title: "Real Category",
          isEmpty: false,
          data: nonEmptyData,
        },
      ],
      [
        "unit-1",
        {
          id: "unit-1",
          title: "Unit 1",
          summary: "Unit 1 summary",
          isEmpty: false,
          data: nonEmptyData,
        },
      ],
      [
        "flat-1",
        {
          id: "flat-1",
          title: "Flat Legacy Doc",
          isEmpty: false,
          data: nonEmptyData,
        },
      ],
    ]);

    const { categories, virtualDefault } = classifyCollectionRoots(
      [emptyCatNode, realCatNode, flatUnitNode],
      docsById
    );

    expect(categories).toHaveLength(3);
    expect(categories[0].id).toBe("cat-empty");
    expect(categories[0].isVirtual).toBe(false);
    expect(categories[0].description).toBe("Category summary");
    expect(categories[1].id).toBe("cat-real");
    expect(categories[1].description).toBe("Hello unit body");
    expect(virtualDefault?.id).toBe(VIRTUAL_DEFAULT_CATEGORY_ID);
    expect(virtualDefault?.title).toBe(VIRTUAL_DEFAULT_CATEGORY_TITLE);
    expect(virtualDefault?.units.map((u) => u.node.id)).toEqual(["flat-1"]);
  });

  it("prefers summary over legacy body text in getCategoryDescription", () => {
    expect(
      getCategoryDescription({
        id: "c1",
        title: "C1",
        summary: "  New summary  ",
        isEmpty: false,
        data: nonEmptyData,
      })
    ).toBe("New summary");

    expect(
      getCategoryDescription({
        id: "c2",
        title: "C2",
        summary: null,
        isEmpty: false,
        data: nonEmptyData,
      })
    ).toBe("Hello unit body");
  });

  it("resolves document tiers and routes categories to browse view (FR-014)", () => {
    const unit1 = makeNode("unit-1", "Unit 1", [
      makeNode("doc-1", "Doc 1", [makeNode("doc-2", "Doc 2")]),
    ]);
    const unit2 = makeNode("unit-2", "Unit 2");
    const cat = makeNode("cat-1", "Category 1", [unit1, unit2]);
    const flat = makeNode("flat-1", "Flat Unit");
    const collection = makeCollection("col-1", [cat, flat]);

    const docsById = new Map<string, PortalDocLike>([
      [
        "cat-1",
        {
          id: "cat-1",
          title: "Category 1",
          isEmpty: true,
          collectionId: "col-1",
        },
      ],
      [
        "unit-1",
        {
          id: "unit-1",
          title: "Unit 1",
          isEmpty: false,
          collectionId: "col-1",
        },
      ],
      [
        "doc-2",
        {
          id: "doc-2",
          title: "Doc 2",
          isEmpty: false,
          collectionId: "col-1",
        },
      ],
      [
        "flat-1",
        {
          id: "flat-1",
          title: "Flat Unit",
          isEmpty: false,
          data: nonEmptyData,
          collectionId: "col-1",
        },
      ],
    ]);

    const catCtx = resolveDocumentTier(
      docsById.get("cat-1")!,
      collection,
      docsById
    );
    expect(catCtx.kind).toBe("category");
    expect(
      resolveDocumentRoute(docsById.get("cat-1")!, collection, docsById)
    ).toBe("/collection/col-1?category=cat-1");

    const doc2Ctx = resolveDocumentTier(
      docsById.get("doc-2")!,
      collection,
      docsById
    );
    expect(doc2Ctx.kind).toBe("unit-doc");
    if (doc2Ctx.kind === "unit-doc") {
      expect(doc2Ctx.unitRoot.id).toBe("unit-1");
      expect(doc2Ctx.ancestors.map((a) => a.id)).toEqual(["doc-1"]);
      expect(doc2Ctx.siblings.map((s) => s.id)).toEqual(["unit-2"]);
    }

    const flatCtx = resolveDocumentTier(
      docsById.get("flat-1")!,
      collection,
      docsById
    );
    expect(flatCtx.kind).toBe("unit-home");
    if (flatCtx.kind === "unit-home") {
      expect(flatCtx.isFlatUnit).toBe(true);
      expect(flatCtx.category.id).toBe(VIRTUAL_DEFAULT_CATEGORY_ID);
    }

    const orphanCtx = resolveDocumentTier(
      { id: "d-orphan", title: "Draft", isDraft: true, collectionId: null },
      undefined,
      docsById
    );
    expect(orphanCtx.kind).toBe("orphan-draft");
  });

  it("keeps the same saved reading order on the unit and chapter pages after edits", () => {
    const intro = makeNode("intro", "Welcome");
    const lesson = makeNode("lesson", "Agents", [
      makeNode("example", "Example"),
    ]);
    const end = makeNode("end", "2. Original heading");
    const unit = makeNode("unit", "Course", [intro, lesson, end]);
    const category = makeNode("category", "Guides", [unit]);
    const collection = makeCollection("domain", [category]);
    const findPath = collection.pathToDocument;

    // The synthetic homepage node only has the loaded documents, newest first.
    collection.pathToDocument = (id) =>
      id === unit.id
        ? [category, { ...unit, children: [end, intro] }]
        : findPath(id);
    collection.sortedDocuments = [
      { ...category, children: [{ ...unit, children: [end, lesson, intro] }] },
    ];
    const docs = new Map<string, PortalDocLike>();
    for (const current of [unit, lesson, end]) {
      const ctx = resolveDocumentTier(current, collection, docs);
      if (ctx.kind !== "unit-home" && ctx.kind !== "unit-doc") {
        throw new Error("Expected a unit page");
      }
      expect(flattenUnitDFS(ctx.unitRoot).map((n) => n.id)).toEqual([
        "unit",
        "intro",
        "lesson",
        "example",
        "end",
      ]);
      expect(getPrevNextNodes(ctx.unitRoot, "intro").next).toBe(lesson);
      expect(ctx.unitRoot.children[2].title).toBe("2. Original heading");
      intro.title = "Updated introduction";
      docs.set(intro.id, { ...intro, updatedAt: "2026-12-23T00:00:00Z" });
    }
  });

  it("flattens unit DFS with unit root at index 0 and computes prev/next and ancestors", () => {
    const unitRoot = makeNode("u", "Unit", [
      makeNode("a", "A", [makeNode("a1", "A1")]),
      makeNode("b", "B"),
    ]);

    expect(flattenUnitDFS(unitRoot).map((n) => n.id)).toEqual([
      "u",
      "a",
      "a1",
      "b",
    ]);
    expect(getAncestorIdsInUnit(unitRoot, "a1")).toEqual(["u", "a"]);

    const nav = getPrevNextNodes(unitRoot, "a1");
    expect(nav.prev?.id).toBe("a");
    expect(nav.next?.id).toBe("b");
  });

  it("places a domain between its new neighbors or at either end", () => {
    const domains = ["a", "b", "c", "d"].map((id) => ({ id, index: id }));
    const forward = getDomainMoveIndex(domains, "a", "c");
    const backward = getDomainMoveIndex(domains, "d", "b");
    expect(forward && forward > "c" && forward < "d").toBe(true);
    expect(backward && backward > "a" && backward < "b").toBe(true);
    expect((getDomainMoveIndex(domains, "d", "a") ?? "a") < "a").toBe(true);
    expect((getDomainMoveIndex(domains, "a", "d") ?? "d") > "d").toBe(true);
    expect(getDomainMoveIndex(domains, "a", "a")).toBeUndefined();
    expect(getDomainMoveIndex(domains, "a", "missing")).toBeUndefined();
  });

  it("computes reorder index compensating documentMover forward offset", () => {
    expect(computeReorderApiIndex(0, 2)).toBe(3);
    expect(computeReorderApiIndex(3, 1)).toBe(1);
    expect(computeReorderApiIndex(2, 2)).toBe(2);
  });

  it("switches collection sort to index before manual reorder", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    await ensureCollectionIndexSort({
      sort: { field: "title", direction: "asc" },
      save,
    });
    expect(save).toHaveBeenCalledWith({
      sort: { field: "index", direction: "asc" },
    });
  });

  it("promotes virtual 默认 category and migrates remaining flat units", async () => {
    const unitSave = vi.fn().mockResolvedValue(undefined);
    const createDocument = vi
      .fn()
      .mockResolvedValueOnce({ id: "real-default", save: vi.fn() })
      .mockResolvedValueOnce({ id: "new-unit", save: unitSave });
    const moveDocument = vi.fn().mockResolvedValue(undefined);

    const result = await promoteVirtualDefaultCategory({
      collectionId: "col-1",
      unitTitle: "  New Unit  ",
      unitSummary: "  Unit desc  ",
      fullWidth: true,
      existingCategories: [
        {
          id: VIRTUAL_DEFAULT_CATEGORY_ID,
          title: VIRTUAL_DEFAULT_CATEGORY_TITLE,
          description: "",
          isVirtual: true,
          units: [
            { node: makeNode("flat-1", "Flat 1") },
            { node: makeNode("flat-2", "Flat 2") },
          ],
        },
      ],
      services: { createDocument, moveDocument },
    });

    expect(result.categoryId).toBe("real-default");
    expect(result.migrationErrors).toBe(0);
    expect(createDocument).toHaveBeenCalledTimes(2);
    expect(createDocument).toHaveBeenNthCalledWith(
      1,
      expect.not.objectContaining({ fullWidth: true })
    );
    expect(createDocument).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        title: "New Unit",
        parentDocumentId: "real-default",
        fullWidth: true,
      })
    );
    expect(unitSave).toHaveBeenCalledWith({ summary: "Unit desc" });
    expect(moveDocument).toHaveBeenCalledTimes(2);
    expect(moveDocument).toHaveBeenNthCalledWith(1, {
      documentId: "flat-1",
      collectionId: "col-1",
      parentDocumentId: "real-default",
    });
  });
});
