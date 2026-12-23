import { Provider } from "mobx-react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import stores from "~/stores";
import { client } from "~/utils/ApiClient";
import { PortalTopbar } from "./PortalTopbar";

vi.mock("../PortalContext", () => ({
  usePortalShell: () => ({ activeDomainId: "a" }),
}));

describe("PortalTopbar", () => {
  it("renders text-only domains and persists a horizontal drag", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const post = vi.mocked(client.post).mockClear();
    stores.collections.clear();
    for (const id of ["a", "b", "c"]) {
      stores.collections.add({ id, name: id, index: id, icon: "📁" });
      stores.policies.add({
        id,
        abilities: { move: true, readDocument: true },
      });
    }

    try {
      await act(async () => {
        root.render(
          <Provider rootStore={stores}>
            <PortalTopbar />
          </Provider>
        );
      });
      const nav = container.querySelector('nav[aria-label="知识领域"]');
      const buttons = Array.from(nav?.querySelectorAll("button") ?? []);
      expect(buttons.map((button) => button.textContent)).toEqual([
        "a",
        "b",
        "c",
        "",
      ]);
      buttons.forEach((button, i) => {
        vi.spyOn(button, "getBoundingClientRect").mockReturnValue(
          new DOMRect(i * 80, 0, 80, 32)
        );
      });
      post.mockResolvedValueOnce({ success: true, data: { index: "d" } });
      async function mouse(type: string, x: number) {
        await act(async () => {
          buttons[0].dispatchEvent(
            new MouseEvent(type, {
              bubbles: true,
              clientX: x,
              clientY: 16,
              button: 0,
            })
          );
        });
      }
      await mouse("mousedown", 40);
      await mouse("mousemove", 50);
      await mouse("mousemove", 200);
      await mouse("mouseup", 200);
      expect(post).toHaveBeenCalledExactlyOnceWith("/collections.move", {
        id: "a",
        index: expect.any(String),
      });
      expect(
        Array.from(
          nav?.querySelectorAll("button") ?? [],
          (button) => button.textContent
        )
      ).toEqual(["b", "c", "a", ""]);
    } finally {
      act(() => root.unmount());
      container.remove();
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      post.mockReset();
    }
  });
});
