import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { observer } from "mobx-react";
import * as React from "react";
import { toast } from "sonner";
import styled from "styled-components";
import type Collection from "~/models/Collection";
import type Document from "~/models/Document";
import useStores from "~/hooks/useStores";
import { usePortalShell } from "../PortalContext";
import { CategoryFormModal } from "../modals/CategoryFormModal";
import { ConfirmDeleteModal } from "../modals/ConfirmDeleteModal";
import type { PortalCategory } from "../utils/hierarchy";
import {
  computeReorderApiIndex,
  ensureCollectionIndexSort,
} from "../utils/reorder";
import { PortalDropdownMenu, type PortalMenuItem } from "./PortalContextMenus";
import { DotsIcon } from "./PortalIcons";

interface PortalCategorySidebarProps {
  collection: Collection;
  categories: PortalCategory[];
  selectedCategoryId?: string;
  onSelectCategory: (categoryId: string) => void;
  onRefresh: () => void;
}

/**
 * Left category sidebar (`240px` desktop / `268px` `<768px` overlay drawer)
 * for the Domain Browse view: direct category list without heading or `"全部"`,
 * low-saturation active indicator, hover `···` menu, sibling DnD reorder, and
 * `+ 新建分类`.
 *
 * @param props Collection, classified categories, active selection, and callbacks.
 * @returns PortalCategorySidebar component.
 */
export const PortalCategorySidebar = observer(function PortalCategorySidebar({
  collection,
  categories,
  selectedCategoryId,
  onSelectCategory,
  onRefresh,
}: PortalCategorySidebarProps) {
  const { documents } = useStores();
  const portal = usePortalShell();
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingCategoryDoc, setEditingCategoryDoc] = React.useState<
    Document | undefined
  >(undefined);
  const [deletingCategory, setDeletingCategory] =
    React.useState<PortalCategory | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const realCategories = React.useMemo(
    () => categories.filter((c) => !c.isVirtual),
    [categories]
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }

    const fromIndex = realCategories.findIndex((c) => c.id === active.id);
    const toIndex = realCategories.findIndex((c) => c.id === over.id);
    if (fromIndex === -1 || toIndex === -1) {
      return;
    }

    try {
      await ensureCollectionIndexSort(collection);
      await documents.move({
        documentId: String(active.id),
        collectionId: collection.id,
        parentDocumentId: null,
        index: computeReorderApiIndex(fromIndex, toIndex),
      });
      await collection.fetchDocuments({ force: true });
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "排序失败");
    }
  };

  const handleRequestDelete = (cat: PortalCategory) => {
    if (cat.units.length > 0) {
      toast.error("分类下还有知识单元，请先移走");
      return;
    }

    setDeletingCategory(cat);
  };

  const handleConfirmDelete = async () => {
    const doc = deletingCategory?.document
      ? documents.get(deletingCategory.id)
      : undefined;
    if (!doc) {
      return;
    }

    try {
      await doc.delete();
      await collection.fetchDocuments({ force: true });
      toast.success("已删除分类");
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除分类失败");
    }
  };

  const virtualCategories = categories.filter((c) => c.isVirtual);

  const sidebarContent = (
    <Aside $mobileOpen={portal.mobileDrawerOpen}>
      <ListScroll>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={(e) => {
            void handleDragEnd(e);
          }}
        >
          <SortableContext
            items={realCategories.map((c) => c.id)}
            strategy={verticalListSortingStrategy}
          >
            {realCategories.map((cat) => {
              const docModel = documents.get(cat.id);
              const menuItems: PortalMenuItem[] = [
                {
                  id: "edit-cat",
                  label: "编辑名称与说明",
                  onSelect: () => {
                    setEditingCategoryDoc(docModel);
                    setFormOpen(true);
                  },
                },
                { id: "sep-cat", type: "separator" },
                {
                  id: "del-cat",
                  label: "删除分类",
                  danger: true,
                  onSelect: () => handleRequestDelete(cat),
                },
              ];

              return (
                <SortableCategoryRow
                  key={cat.id}
                  category={cat}
                  selected={cat.id === selectedCategoryId}
                  menuItems={menuItems}
                  onSelect={() => {
                    onSelectCategory(cat.id);
                    portal.closeMobileDrawer();
                  }}
                />
              );
            })}
          </SortableContext>
        </DndContext>

        {virtualCategories.map((cat) => (
          <CategoryRowButton
            key={cat.id}
            className={
              cat.id === selectedCategoryId
                ? "portal-soft-active portal-bar-active"
                : "portal-soft-hover"
            }
            onClick={() => {
              onSelectCategory(cat.id);
              portal.closeMobileDrawer();
            }}
          >
            <CategoryName>{cat.title}</CategoryName>
            <CategoryCount>{cat.units.length}</CategoryCount>
          </CategoryRowButton>
        ))}

        <NewCategoryButton
          type="button"
          className="portal-soft-hover"
          onClick={() => {
            setEditingCategoryDoc(undefined);
            setFormOpen(true);
          }}
        >
          + 新建分类
        </NewCategoryButton>
      </ListScroll>

      <CategoryFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        collectionId={collection.id}
        categoryDoc={editingCategoryDoc}
        onSaved={(savedDoc) => {
          void collection.fetchDocuments({ force: true }).then(() => {
            onSelectCategory(savedDoc.id);
            onRefresh();
          });
        }}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingCategory)}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingCategory(null);
          }
        }}
        title="删除分类"
        description={`确定删除空分类「${deletingCategory?.title ?? ""}」吗？`}
        onConfirm={handleConfirmDelete}
      />
    </Aside>
  );

  return (
    <>
      {portal.mobileDrawerOpen && (
        <MobileBackdrop onClick={portal.closeMobileDrawer} />
      )}
      {sidebarContent}
    </>
  );
});

interface SortableCategoryRowProps {
  category: PortalCategory;
  selected: boolean;
  menuItems: PortalMenuItem[];
  onSelect: () => void;
}

function SortableCategoryRow({
  category,
  selected,
  menuItems,
  onSelect,
}: SortableCategoryRowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: category.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
  };

  return (
    <RowWrapper
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={
        selected ? "portal-soft-active portal-bar-active" : "portal-soft-hover"
      }
      onClick={onSelect}
    >
      <CategoryName>{category.title}</CategoryName>
      <RightSlot>
        <CountLabel className="cat-count">{category.units.length}</CountLabel>
        <MenuWrapper className="cat-menu">
          <PortalDropdownMenu
            items={menuItems}
            onTriggerClick={(e) => e.stopPropagation()}
            trigger={
              <RowMenuButton
                type="button"
                aria-label="分类操作"
                onClick={(e) => e.stopPropagation()}
              >
                <DotsIcon size={13} />
              </RowMenuButton>
            }
          />
        </MenuWrapper>
      </RightSlot>
    </RowWrapper>
  );
}

const MobileBackdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(0, 0, 0, 0.4);

  @media (min-width: 768px) {
    display: none;
  }
`;

const Aside = styled.aside<{ $mobileOpen: boolean }>`
  display: ${({ $mobileOpen }) => ($mobileOpen ? "flex" : "none")};
  flex-direction: column;
  width: 268px;
  background: var(--sidebar);
  border-right: 1px solid var(--border);
  padding: 10px;
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: 50;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25);

  @media (min-width: 768px) {
    position: static;
    display: flex;
    flex-shrink: 0;
    width: 240px;
    z-index: auto;
    box-shadow: none;
  }
`;

const ListScroll = styled.div`
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const RowWrapper = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 34px;
  padding: 0 10px;
  border-radius: 7px;
  cursor: pointer;
  color: var(--muted-foreground);
  font-size: 13.5px;
  user-select: none;

  .cat-menu {
    display: none;
  }

  &:hover .cat-count {
    display: none;
  }

  &:hover .cat-menu {
    display: inline-flex;
  }
`;

const CategoryRowButton = styled.button`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  height: 34px;
  padding: 0 10px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--muted-foreground);
  font-size: 13.5px;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
`;

const CategoryName = styled.span`
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: inherit;
`;

const RightSlot = styled.span`
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  min-width: 22px;
`;

const CountLabel = styled.span`
  font-size: 12px;
  color: var(--muted-foreground);
`;

const CategoryCount = styled(CountLabel)`
  flex-shrink: 0;
`;

const MenuWrapper = styled.span`
  display: inline-flex;
  align-items: center;
`;

const RowMenuButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--muted-foreground);
  cursor: pointer;

  &:hover {
    background: color-mix(in srgb, var(--foreground) 8%, transparent);
    color: var(--foreground);
  }
`;

const NewCategoryButton = styled.button`
  display: flex;
  align-items: center;
  width: 100%;
  height: 32px;
  margin-top: 6px;
  padding: 0 10px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--muted-foreground);
  font-size: 13px;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
`;
