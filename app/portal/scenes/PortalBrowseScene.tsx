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
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { observer } from "mobx-react";
import * as React from "react";
import type { RouteComponentProps } from "react-router-dom";
import { toast } from "sonner";
import styled from "styled-components";
import type Collection from "~/models/Collection";
import type Document from "~/models/Document";
import Error404 from "~/scenes/Errors/Error404";
import PlaceholderDocument from "~/components/PlaceholderDocument";
import useStores from "~/hooks/useStores";
import history from "~/utils/history";
import { homePath } from "~/utils/routeHelpers";
import { usePortalShell } from "../PortalContext";
import { PortalCategorySidebar } from "../components/PortalCategorySidebar";
import {
  PortalDropdownMenu,
  type PortalMenuItem,
} from "../components/PortalContextMenus";
import { DotsIcon } from "../components/PortalIcons";
import { SubbarActionButton } from "../components/PortalSubbar";
import { CategoryFormModal } from "../modals/CategoryFormModal";
import { ConfirmDeleteModal } from "../modals/ConfirmDeleteModal";
import { MoveTargetModal } from "../modals/MoveTargetModal";
import { UnitFormModal } from "../modals/UnitFormModal";
import {
  classifyCollectionRoots,
  collectionCategoryPath,
  getPortalDomainIcon,
  type PortalUnitNode,
} from "../utils/hierarchy";
import {
  computeReorderApiIndex,
  ensureCollectionIndexSort,
} from "../utils/reorder";
import { formatPortalRelativeTime } from "../utils/tree";

type Params = {
  collectionSlug: string;
  tab?: string;
};

/**
 * Domain Browse view (`/collection/:collectionSlug`) combining the left
 * category sidebar and the full-width 1–5 column Knowledge Unit card grid.
 *
 * @param props React Router route props.
 * @returns PortalBrowseScene component.
 */
export const PortalBrowseScene = observer(function PortalBrowseScene({
  match,
  location,
}: RouteComponentProps<Params>) {
  const { collections, documents } = useStores();
  const portal = usePortalShell();
  const { collectionSlug } = match.params;
  const [loading, setLoading] = React.useState(true);
  const [notFound, setNotFound] = React.useState(false);
  const [, setRefreshTick] = React.useState(0);
  const [categoryModalOpen, setCategoryModalOpen] = React.useState(false);
  const [unitModalOpen, setUnitModalOpen] = React.useState(false);
  const [editingUnit, setEditingUnit] = React.useState<Document | undefined>(
    undefined
  );
  const [movingUnit, setMovingUnit] = React.useState<Document | null>(null);
  const [deletingUnit, setDeletingUnit] = React.useState<Document | null>(null);

  const collection = collections.get(collectionSlug);

  React.useEffect(() => {
    let active = true;
    const loadDomainData = async () => {
      setLoading(true);
      setNotFound(false);
      try {
        const col: Collection =
          collections.get(collectionSlug) ??
          (await collections.fetch(collectionSlug));
        await col.fetchDocuments({ force: true });

        // Paginate all documents in this collection so root classification has
        // `isEmpty` and `summary` populated for every unit/category.
        let offset = 0;
        const limit = 100;
        while (active) {
          const page = await documents.fetchPage({
            collectionId: col.id,
            limit,
            offset,
          });
          if (page.length < limit) {
            break;
          }
          offset += limit;
        }
      } catch {
        if (active) {
          setNotFound(true);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadDomainData();
    return () => {
      active = false;
    };
  }, [collectionSlug, collections, documents]);

  const docsById = React.useMemo(() => {
    const map = new Map<string, Document>();
    for (const doc of documents.all) {
      map.set(doc.id, doc);
    }
    return map;
  }, [documents.all]);

  const EMPTY_NODES: NonNullable<Collection["documents"]> = React.useMemo(
    () => [],
    []
  );
  const rootNodes =
    collection?.sortedDocuments ?? collection?.documents ?? EMPTY_NODES;
  const { categories } = React.useMemo(
    () => classifyCollectionRoots(rootNodes, docsById),
    [docsById, rootNodes]
  );

  const queryCategoryParam = React.useMemo(() => {
    const params = new URLSearchParams(location.search);
    return params.has("category") ? (params.get("category") ?? "") : undefined;
  }, [location.search]);

  const activeCategory = React.useMemo(() => {
    if (categories.length === 0) {
      return undefined;
    }

    if (queryCategoryParam === "") {
      return categories[0];
    }

    if (queryCategoryParam) {
      const matched = categories.find((c) => c.id === queryCategoryParam);
      if (matched) {
        return matched;
      }
    }

    if (collection) {
      const remembered = portal.getSelectedCategory(collection.id);
      if (remembered) {
        const matched = categories.find((c) => c.id === remembered);
        if (matched) {
          return matched;
        }
      }
    }

    return categories[0];
  }, [categories, collection, portal, queryCategoryParam]);

  React.useEffect(() => {
    if (collection && activeCategory) {
      portal.setSelectedCategory(collection.id, activeCategory.id);
    }
  }, [activeCategory, collection, portal]);

  React.useEffect(() => {
    portal.setActiveDomainId(collection?.id ?? null);
    portal.setSubbarAutoHideDocKey(null);

    if (!collection) {
      return;
    }

    const breadcrumbs = [
      { id: "home", label: "首页", onClick: () => history.push(homePath()) },
      {
        id: collection.id,
        label: collection.name,
        icon: getPortalDomainIcon(collection.icon),
        onClick: () => {
          if (categories[0]) {
            history.push(collectionCategoryPath(collection, categories[0].id));
          }
        },
      },
    ];
    if (activeCategory) {
      breadcrumbs.push({
        id: activeCategory.id,
        label: activeCategory.title,
        icon: undefined,
        onClick: () =>
          history.push(collectionCategoryPath(collection, activeCategory.id)),
      });
    }

    portal.setSubbarConfig({
      visible: true,
      breadcrumbs,
      showSidebarToggle: true,
      sidebarToggleMobileOnly: true,
      onToggleSidebar: portal.toggleMobileDrawer,
    });

    if (activeCategory) {
      portal.setPaletteContextCommand({
        id: "cmd-new-unit-in-browse",
        label: `在「${activeCategory.title}」中新建知识单元`,
        onRun: () => {
          setEditingUnit(undefined);
          setUnitModalOpen(true);
        },
      });
    } else {
      portal.setPaletteContextCommand(null);
    }
  }, [activeCategory, categories, collection, portal]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const handleSelectCategory = React.useCallback(
    (categoryId: string) => {
      if (!collection) {
        return;
      }

      portal.setSelectedCategory(collection.id, categoryId);
      history.replace(collectionCategoryPath(collection, categoryId));
    },
    [collection, portal]
  );

  const handleCardDragEnd = async (event: DragEndEvent) => {
    if (!collection || !activeCategory) {
      return;
    }

    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }

    const units = activeCategory.units;
    const fromIndex = units.findIndex((u) => u.node.id === active.id);
    const toIndex = units.findIndex((u) => u.node.id === over.id);
    if (fromIndex === -1 || toIndex === -1) {
      return;
    }

    try {
      await ensureCollectionIndexSort(collection);
      await documents.move({
        documentId: String(active.id),
        collectionId: collection.id,
        parentDocumentId: activeCategory.isVirtual ? null : activeCategory.id,
        index: computeReorderApiIndex(fromIndex, toIndex),
      });
      await collection.fetchDocuments({ force: true });
      setRefreshTick((n) => n + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "排序失败");
    }
  };

  const handleDuplicateUnit = async (unitDoc: Document) => {
    try {
      const copies = await documents.duplicate(unitDoc, {
        recursive: true,
        publish: true,
      });
      await collection?.fetchDocuments({ force: true });
      const newUnit = copies[0];
      toast.success("已创建副本");
      if (newUnit) {
        history.push(newUnit.path);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "创建副本失败");
    }
  };

  const handleArchiveUnit = async (unitDoc: Document) => {
    try {
      await unitDoc.archive();
      await collection?.fetchDocuments({ force: true });
      toast.success("已归档");
      setRefreshTick((n) => n + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "归档失败");
    }
  };

  const handleConfirmDeleteUnit = async () => {
    if (!deletingUnit) {
      return;
    }

    try {
      await deletingUnit.delete();
      await collection?.fetchDocuments({ force: true });
      toast.success("已移入回收站");
      setRefreshTick((n) => n + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    }
  };

  if (notFound) {
    return <Error404 />;
  }

  if (!collection && loading) {
    return (
      <LoadingStage>
        <PlaceholderDocument />
      </LoadingStage>
    );
  }

  if (!collection) {
    return <Error404 />;
  }

  const units = activeCategory?.units ?? [];

  return (
    <BrowseShell>
      <PortalCategorySidebar
        collection={collection}
        categories={categories}
        selectedCategoryId={activeCategory?.id}
        onSelectCategory={handleSelectCategory}
        onRefresh={() => setRefreshTick((n) => n + 1)}
      />

      <MainScroll>
        <MainInner>
          {!activeCategory ? (
            <EmptyState>
              <EmptyTitle>这个领域还没有分类</EmptyTitle>
              <SubbarActionButton
                type="button"
                $primary
                onClick={() => setCategoryModalOpen(true)}
              >
                + 新建分类
              </SubbarActionButton>
            </EmptyState>
          ) : (
            <>
              <CategoryHeader>
                <CategoryHeadingBlock>
                  <CategoryTitle>{activeCategory.title}</CategoryTitle>
                  {activeCategory.description && (
                    <CategoryDescription>
                      {activeCategory.description}
                    </CategoryDescription>
                  )}
                </CategoryHeadingBlock>
                <SubbarActionButton
                  type="button"
                  $primary
                  onClick={() => {
                    setEditingUnit(undefined);
                    setUnitModalOpen(true);
                  }}
                >
                  + 新建知识单元
                </SubbarActionButton>
              </CategoryHeader>

              {units.length === 0 ? (
                <EmptyState>
                  <EmptyTitle>这个分类还没有知识单元</EmptyTitle>
                  <SubbarActionButton
                    type="button"
                    $primary
                    onClick={() => {
                      setEditingUnit(undefined);
                      setUnitModalOpen(true);
                    }}
                  >
                    + 新建知识单元
                  </SubbarActionButton>
                </EmptyState>
              ) : (
                <DndContext
                  sensors={sensors}
                  collisionDetection={closestCenter}
                  onDragEnd={(e) => {
                    void handleCardDragEnd(e);
                  }}
                >
                  <SortableContext
                    items={units.map((u) => u.node.id)}
                    strategy={rectSortingStrategy}
                  >
                    <UnitGrid>
                      {units.map((unit) => {
                        const unitDoc = documents.get(unit.node.id);
                        const menuItems: PortalMenuItem[] = unitDoc
                          ? [
                              {
                                id: "edit-unit",
                                label: "编辑名称与简介",
                                onSelect: () => {
                                  setEditingUnit(unitDoc);
                                  setUnitModalOpen(true);
                                },
                              },
                              {
                                id: "move-unit",
                                label: "移动到…",
                                onSelect: () => setMovingUnit(unitDoc),
                              },
                              {
                                id: "dup-unit",
                                label: "创建副本",
                                onSelect: () => {
                                  void handleDuplicateUnit(unitDoc);
                                },
                              },
                              { id: "sep-unit", type: "separator" },
                              {
                                id: "arch-unit",
                                label: "归档",
                                onSelect: () => {
                                  void handleArchiveUnit(unitDoc);
                                },
                              },
                              {
                                id: "del-unit",
                                label: "删除",
                                danger: true,
                                onSelect: () => setDeletingUnit(unitDoc),
                              },
                            ]
                          : [];

                        return (
                          <SortableUnitCard
                            key={unit.node.id}
                            unit={unit}
                            unitDoc={unitDoc}
                            menuItems={menuItems}
                            onOpen={() =>
                              history.push(unitDoc?.path ?? unit.node.url)
                            }
                          />
                        );
                      })}
                    </UnitGrid>
                  </SortableContext>
                </DndContext>
              )}
            </>
          )}
        </MainInner>
      </MainScroll>

      <CategoryFormModal
        open={categoryModalOpen}
        onOpenChange={setCategoryModalOpen}
        collectionId={collection.id}
        onSaved={(saved) => {
          void collection.fetchDocuments({ force: true }).then(() => {
            handleSelectCategory(saved.id);
          });
        }}
      />

      <UnitFormModal
        open={unitModalOpen}
        onOpenChange={setUnitModalOpen}
        collectionId={collection.id}
        categories={categories}
        defaultCategoryId={activeCategory?.id}
        unitDoc={editingUnit}
        onSaved={(_doc, targetCatId) => {
          if (targetCatId) {
            handleSelectCategory(targetCatId);
          }
          setRefreshTick((n) => n + 1);
        }}
      />

      <MoveTargetModal
        open={Boolean(movingUnit)}
        onOpenChange={(open) => {
          if (!open) {
            setMovingUnit(null);
          }
        }}
        document={movingUnit}
        mode="unit-to-category"
        onMoved={() => setRefreshTick((n) => n + 1)}
      />

      <ConfirmDeleteModal
        open={Boolean(deletingUnit)}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingUnit(null);
          }
        }}
        title="删除知识单元"
        description={
          (deletingUnit?.children.length ?? 0) > 0
            ? "其下级文档会一并移入回收站，30 天内可恢复。"
            : "文档会移入回收站，30 天内可恢复。"
        }
        onConfirm={handleConfirmDeleteUnit}
      />
    </BrowseShell>
  );
});

interface SortableUnitCardProps {
  unit: PortalUnitNode;
  unitDoc?: Document;
  menuItems: PortalMenuItem[];
  onOpen: () => void;
}

function SortableUnitCard({
  unit,
  unitDoc,
  menuItems,
  onOpen,
}: SortableUnitCardProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: unit.node.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
  };

  const summary = unitDoc?.summary?.trim();

  return (
    <UnitCard
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onOpen}
    >
      <CardTop>
        <CardTitle>{unitDoc?.title ?? unit.node.title}</CardTitle>
        {menuItems.length > 0 && (
          <CardMenuSlot className="unit-card-menu">
            <PortalDropdownMenu
              items={menuItems}
              onTriggerClick={(e) => e.stopPropagation()}
              trigger={
                <CardMenuButton
                  type="button"
                  aria-label="知识单元操作"
                  onClick={(e) => e.stopPropagation()}
                >
                  <DotsIcon size={14} />
                </CardMenuButton>
              }
            />
          </CardMenuSlot>
        )}
      </CardTop>

      <CardSummary>
        {summary ? summary : <EmptySummary>暂无简介</EmptySummary>}
      </CardSummary>

      <CardFooter>
        更新于 {formatPortalRelativeTime(unitDoc?.updatedAt)}
      </CardFooter>
    </UnitCard>
  );
}

const LoadingStage = styled.div`
  flex: 1;
  padding: 40px;
  background: var(--background);
`;

const BrowseShell = styled.div`
  flex: 1;
  display: flex;
  min-width: 0;
  min-height: 0;
  background: var(--background);
`;

const MainScroll = styled.div`
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  background: var(--background);
`;

const MainInner = styled.div`
  width: 100%;
  padding: 24px 20px;
  display: flex;
  flex-direction: column;
  gap: 24px;

  @media (min-width: 640px) {
    padding: 28px 32px;
  }
`;

const CategoryHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--border);
`;

const CategoryHeadingBlock = styled.div`
  min-width: 0;
  flex: 1;
`;

const CategoryTitle = styled.h1`
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--foreground);
`;

const CategoryDescription = styled.p`
  margin: 6px 0 0;
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--muted-foreground);
`;

const UnitGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(1, minmax(0, 1fr));
  gap: 16px;

  @media (min-width: 640px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  @media (min-width: 1024px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  @media (min-width: 1280px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  @media (min-width: 1536px) {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
`;

const UnitCard = styled.div`
  display: flex;
  flex-direction: column;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--card);
  cursor: pointer;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;

  .unit-card-menu {
    opacity: 0;
    transition: opacity 0.12s ease;
  }

  &:hover {
    border-color: color-mix(in srgb, var(--primary) 40%, var(--border));
    box-shadow: 0 2px 12px rgba(15, 23, 42, 0.05);
  }

  &:hover .unit-card-menu,
  &:focus-within .unit-card-menu {
    opacity: 1;
  }
`;

const CardTop = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
`;

const CardTitle = styled.h3`
  margin: 0;
  min-width: 0;
  flex: 1;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const CardMenuSlot = styled.span`
  flex-shrink: 0;
`;

const CardMenuButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--muted-foreground);
  cursor: pointer;

  &:hover {
    background: color-mix(in srgb, var(--foreground) 8%, transparent);
    color: var(--foreground);
  }
`;

const CardSummary = styled.div`
  margin-top: 8px;
  flex: 1;
  min-height: 40px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--muted-foreground);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const EmptySummary = styled.span`
  opacity: 0.6;
`;

const CardFooter = styled.div`
  margin-top: 14px;
  padding-top: 10px;
  border-top: 1px solid var(--card-border);
  font-size: 12px;
  color: var(--muted-foreground);
`;

const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 96px 16px;
`;

const EmptyTitle = styled.p`
  margin: 0;
  font-size: 14px;
  color: var(--muted-foreground);
`;
