import { Provider } from "mobx-react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { ProsemirrorDataHelper } from "@shared/utils/ProsemirrorDataHelper";
import stores from "~/stores";
import { client } from "~/utils/ApiClient";
import { MoveTargetModal } from "./MoveTargetModal";

describe("MoveTargetModal", () => {
  const post = vi.mocked(client.post);
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    root = createRoot(document.createElement("div"));
    stores.collections.clear();
    stores.documents.clear();
    stores.policies.clear();
    post.mockClear();
  });

  afterEach(() => {
    act(() => root.unmount());
    post.mockReset();
    vi.unstubAllGlobals();
  });

  it.each([
    { destination: "home", flat: false },
    { destination: "work", flat: false },
    { destination: "work", flat: true },
  ])(
    "moves a unit to $destination (flat root: $flat)",
    async ({ destination, flat }) => {
      const unit = stores.documents.add({
        id: "unit",
        title: "Guide",
        collectionId: "home",
        parentDocumentId: flat ? undefined : "current",
      });
      const child = flat
        ? undefined
        : stores.documents.add({
            id: "child",
            collectionId: "home",
            parentDocumentId: unit.id,
          });
      const category = (id: string) => ({
        id,
        title: "Docker",
        url: `/doc/${id}`,
        children: [],
        data: ProsemirrorDataHelper.getEmpty(),
      });
      const legacyUnit = (id: string) => ({
        ...category(id),
        data: {
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Body" }] },
          ],
        },
      });
      const home = [
        flat ? legacyUnit(unit.id) : category("current"),
        category("home-cat"),
      ];
      const work = [
        category("work-cat"),
        category("read-only"),
        legacyUnit("legacy"),
      ];
      const sort = { field: "index", direction: "asc" };
      post.mockResolvedValueOnce({
        data: [
          { id: "home", name: "Home", index: "a", sort, documents: home },
          { id: "work", name: "Work", index: "b", sort, documents: work },
        ],
        pagination: { total: 2 },
      });
      for (const data of [home, work]) {
        post.mockResolvedValueOnce({
          data,
          policies: data.map(({ id }) => ({
            id,
            abilities: { update: id !== "read-only" },
          })),
        });
      }
      const onMoved = vi.fn();
      await act(async () => {
        root.render(
          <Provider rootStore={stores}>
            <MoveTargetModal
              open
              document={unit}
              mode="unit-to-category"
              onOpenChange={vi.fn()}
              onMoved={onMoved}
            />
          </Provider>
        );
      });
      const select = document.querySelector("select");
      const submit = document.querySelector<HTMLButtonElement>(
        'button[type="submit"]'
      );
      if (!select || !submit) {
        throw new Error("Expected the move controls");
      }
      expect(Array.from(select.options, (option) => option.text)).toEqual([
        "请选择目标位置",
        "Home / Docker",
        "Work / Docker",
      ]);
      expect(submit.disabled).toBe(true);
      const parentDocumentId = `${destination}-cat`;
      act(() => {
        select.value = `${destination}::${parentDocumentId}`;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      });
      expect(document.body.textContent?.includes("访问权限")).toBe(
        destination === "work"
      );
      post
        .mockClear()
        .mockResolvedValueOnce({
          data: {
            documents: [
              { id: unit.id, collectionId: destination, parentDocumentId },
              ...(child
                ? [
                    {
                      id: child.id,
                      collectionId: destination,
                      parentDocumentId: unit.id,
                    },
                  ]
                : []),
            ],
          },
        })
        .mockResolvedValue({ data: [] });
      await act(async () => submit.click());
      expect(post).toHaveBeenCalledWith("/documents.move", {
        id: unit.id,
        collectionId: destination,
        parentDocumentId,
      });
      expect(post).toHaveBeenCalledWith("/collections.documents", {
        id: "home",
      });
      if (destination === "work") {
        expect(post).toHaveBeenCalledWith("/collections.documents", {
          id: "work",
        });
      }
      expect(post).toHaveBeenCalledTimes(destination === "home" ? 2 : 3);
      expect(unit.collectionId).toBe(destination);
      if (child) {
        expect(child.collectionId).toBe(destination);
        expect(child.parentDocumentId).toBe(unit.id);
      }
      expect(onMoved).toHaveBeenCalledWith(destination, parentDocumentId);
    }
  );
});
