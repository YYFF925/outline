import { Provider } from "mobx-react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import stores from "~/stores";
import { client } from "~/utils/ApiClient";
import { classifyCollectionRoots } from "../utils/hierarchy";
import { PortalCategorySidebar } from "./PortalCategorySidebar";

vi.mock("../PortalContext", () => ({
  usePortalShell: () => ({ mobileDrawerOpen: false }),
}));

describe("PortalCategorySidebar", () => {
  let container: HTMLDivElement;
  let root: Root;
  const post = vi.mocked(client.post);

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    post.mockClear();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    post.mockReset();
    vi.unstubAllGlobals();
  });

  async function openDeleteDialog() {
    const collection = stores.collections.add({ id: "domain", name: "Domain" });
    const category = stores.documents.add({
      id: "category",
      title: "Engineering",
      collectionId: collection.id,
    });
    const { categories } = classifyCollectionRoots(
      [
        {
          id: category.id,
          title: category.title,
          url: "/doc/category",
          children: [
            { id: "unit", title: "Unit", url: "/doc/unit", children: [] },
          ],
        },
        { id: "flat", title: "Legacy", url: "/doc/flat", children: [] },
      ],
      new Map([
        [
          category.id,
          { id: category.id, title: category.title, isEmpty: true },
        ],
        ["flat", { id: "flat", title: "Legacy", isEmpty: false }],
      ])
    );

    await act(async () => {
      root.render(
        <Provider rootStore={stores}>
          <PortalCategorySidebar
            collection={collection}
            categories={categories}
            onSelectCategory={vi.fn()}
            onRefresh={vi.fn()}
          />
        </Provider>
      );
    });
    expect(container.textContent).toContain("默认");
    expect(container.querySelectorAll('[aria-label="分类操作"]')).toHaveLength(
      1
    );
    await act(async () => {
      container
        .querySelector('[aria-label="分类操作"]')
        ?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
        );
    });
    await act(async () => {
      Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
        .find((item) => item.textContent === "删除分类")
        ?.click();
    });

    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain("Engineering");
    expect(dialog?.textContent).toContain("所有知识单元和子文档");
    expect(post).not.toHaveBeenCalled();
    return { category, collection };
  }

  async function clickDialogButton(label: string) {
    await act(async () => {
      Array.from(
        document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')
      )
        .find((button) => button.textContent === label)
        ?.click();
    });
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  }

  it("keeps the category and its units when cancelled", async () => {
    await openDeleteDialog();
    await clickDialogButton("取消");
    expect(post).not.toHaveBeenCalled();
  });

  it("trashes a non-empty category with one delete request and no moves", async () => {
    const { category, collection } = await openDeleteDialog();
    post
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({
        data: { id: collection.id, name: collection.name },
      })
      .mockResolvedValueOnce({ data: [] });

    await clickDialogButton("移入回收站");
    expect(
      post.mock.calls.filter(([path]) => path.startsWith("/documents."))
    ).toEqual([["/documents.delete", { id: category.id }]]);
    expect(post).toHaveBeenCalledWith("/collections.documents", {
      id: collection.id,
    });
    expect(category.isDeleted).toBe(true);
  });
});
