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
import { UserPreference, type NavigationNode } from "@shared/types";
import { ProsemirrorDataHelper } from "@shared/utils/ProsemirrorDataHelper";
import type Collection from "~/models/Collection";
import useStores from "~/hooks/useStores";
import history from "~/utils/history";
import { usePortalShell } from "../PortalContext";
import type { PortalCategory } from "../utils/hierarchy";
import {
  computeReorderApiIndex,
  ensureCollectionIndexSort,
} from "../utils/reorder";
import { getAncestorIdsInUnit } from "../utils/tree";
import { ChevronIcon, PlusIcon } from "./PortalIcons";

interface PortalUnitSidebarProps {
  collection: Collection;
  category: PortalCategory;
  unitRoot: NavigationNode;
  activeDocId: string;
  siblings: NavigationNode[];
}

/**
 * Isolated left sidebar for the Knowledge Unit 3-column workbench:
 * - Fixed bold unit header (`15.5px`) clicking back to unit homepage + `+` button
 * - Compact hairline divider
 * - Independently scrollable internal tree (zero icons, depth-1 indented right
 *   relative to unit header, hover `+`, right-aligned chevron, sibling DnD)
 * - Optional `"同属「分类名」"` sibling unit switcher at the bottom
 * - Desktop `[200px, 440px]` drag resizer & `<768px` overlay drawer
 *
 * @param props Collection, category, unitRoot, active document ID, and siblings.
 * @returns PortalUnitSidebar component or null when collapsed on desktop and closed on mobile.
 */
export const PortalUnitSidebar = observer(function PortalUnitSidebar({
  collection,
  category,
  unitRoot,
  activeDocId,
  siblings,
}: PortalUnitSidebarProps) {
  const { auth, ui, documents } = useStores();
  const portal = usePortalShell();
  const [expandedIds, setExpandedIds] = React.useState<Set<string>>(
    () => new Set([unitRoot.id])
  );
  const [resizing, setResizing] = React.useState(false);

  const clampedWidth = Math.min(440, Math.max(200, ui.sidebarWidth || 264));

  // Auto-expand ancestor chain whenever activeDocId changes inside the unit.
  React.useEffect(() => {
    const ancestors = getAncestorIdsInUnit(unitRoot, activeDocId);
    if (ancestors.length === 0) {
      return;
    }

    setExpandedIds((prev) => {
      const next = new Set(prev);
      for (const id of ancestors) {
        next.add(id);
      }
      return next;
    });
  }, [activeDocId, unitRoot]);

  const handleToggleExpand = (nodeId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  };

  const handleCreateChildDoc = async (
    parentId: string,
    event: React.MouseEvent
  ) => {
    event.stopPropagation();
    try {
      const defaultFullWidth = Boolean(
        auth.user?.getPreference(UserPreference.FullWidthDocuments, false)
      );
      const created = await documents.create(
        {
          title: "",
          collectionId: collection.id,
          parentDocumentId: parentId,
          data: ProsemirrorDataHelper.getEmpty(),
          fullWidth: defaultFullWidth,
        },
        { publish: true }
      );
      await collection.fetchDocuments({ force: true });
      setExpandedIds((prev) => new Set(prev).add(parentId));
      portal.closeMobileDrawer();
      history.push(created.path);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "新建文档失败");
    }
  };

  const handleOpenNode = (node: NavigationNode) => {
    const doc = documents.get(node.id);
    portal.closeMobileDrawer();
    history.push(doc?.path ?? node.url);
  };

  const handleStartResize = (event: React.MouseEvent) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = clampedWidth;
    setResizing(true);
    document.body.style.userSelect = "none";

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const nextWidth = Math.min(
        440,
        Math.max(200, startWidth + (moveEvent.clientX - startX))
      );
      ui.set({ sidebarWidth: nextWidth });
    };

    const handleMouseUp = () => {
      setResizing(false);
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  const handleReorderSiblings = async (
    parentId: string,
    items: NavigationNode[],
    fromIndex: number,
    toIndex: number
  ) => {
    try {
      await ensureCollectionIndexSort(collection);
      await documents.move({
        documentId: items[fromIndex].id,
        collectionId: collection.id,
        parentDocumentId: parentId,
        index: computeReorderApiIndex(fromIndex, toIndex),
      });
      await collection.fetchDocuments({ force: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "排序失败");
    }
  };

  const isUnitHomeActive = activeDocId === unitRoot.id;

  return (
    <>
      {portal.mobileDrawerOpen && (
        <MobileBackdrop onClick={portal.closeMobileDrawer} />
      )}
      <Aside
        id="unit-aside"
        $desktopWidth={clampedWidth}
        $desktopCollapsed={ui.sidebarCollapsed}
        $mobileOpen={portal.mobileDrawerOpen}
      >
        <UnitHeaderBlock>
          <UnitTitleRow
            type="button"
            className={
              isUnitHomeActive
                ? "portal-soft-active portal-bar-active"
                : "portal-soft-hover"
            }
            onClick={() => handleOpenNode(unitRoot)}
          >
            <UnitTitleText>
              {documents.get(unitRoot.id)?.title || unitRoot.title}
            </UnitTitleText>
            <AddChildIconBtn
              as="span"
              role="button"
              tabIndex={0}
              title="新建文档"
              aria-label="在单元下新建文档"
              onClick={(e) => void handleCreateChildDoc(unitRoot.id, e)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  void handleCreateChildDoc(
                    unitRoot.id,
                    e as unknown as React.MouseEvent
                  );
                }
              }}
            >
              <PlusIcon size={13} />
            </AddChildIconBtn>
          </UnitTitleRow>
        </UnitHeaderBlock>

        <TreeDivider />

        <TreeScroll>
          <SiblingTreeGroup
            parentId={unitRoot.id}
            nodes={unitRoot.children ?? []}
            depth={0}
            activeDocId={activeDocId}
            expandedIds={expandedIds}
            onOpenNode={handleOpenNode}
            onToggleExpand={handleToggleExpand}
            onCreateChild={(id, e) => void handleCreateChildDoc(id, e)}
            onReorder={(pId, items, fromIdx, toIdx) =>
              void handleReorderSiblings(pId, items, fromIdx, toIdx)
            }
          />
        </TreeScroll>

        {siblings.length > 0 && (
          <SiblingsSection>
            <SiblingsHeading>同属「{category.title}」</SiblingsHeading>
            <SiblingsList>
              {siblings.map((sib) => (
                <SiblingRow
                  key={sib.id}
                  type="button"
                  className="portal-soft-hover"
                  onClick={() => handleOpenNode(sib)}
                >
                  {documents.get(sib.id)?.title || sib.title}
                </SiblingRow>
              ))}
            </SiblingsList>
          </SiblingsSection>
        )}

        <ResizerHandle
          $active={resizing}
          onMouseDown={handleStartResize}
          title="拖动调节侧栏宽度"
        />
      </Aside>
    </>
  );
});

interface SiblingTreeGroupProps {
  parentId: string;
  nodes: NavigationNode[];
  depth: number;
  activeDocId: string;
  expandedIds: Set<string>;
  onOpenNode: (node: NavigationNode) => void;
  onToggleExpand: (nodeId: string, event: React.MouseEvent) => void;
  onCreateChild: (nodeId: string, event: React.MouseEvent) => void;
  onReorder: (
    parentId: string,
    items: NavigationNode[],
    fromIndex: number,
    toIndex: number
  ) => void;
}

const SiblingTreeGroup = observer(function SiblingTreeGroup({
  parentId,
  nodes,
  depth,
  activeDocId,
  expandedIds,
  onOpenNode,
  onToggleExpand,
  onCreateChild,
  onReorder,
}: SiblingTreeGroupProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  if (nodes.length === 0) {
    return null;
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) {
      return;
    }

    const fromIndex = nodes.findIndex((n) => n.id === active.id);
    const toIndex = nodes.findIndex((n) => n.id === over.id);
    if (fromIndex !== -1 && toIndex !== -1) {
      onReorder(parentId, nodes, fromIndex, toIndex);
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={nodes.map((n) => n.id)}
        strategy={verticalListSortingStrategy}
      >
        {nodes.map((node) => (
          <SortableTreeNode
            key={node.id}
            node={node}
            depth={depth}
            activeDocId={activeDocId}
            expandedIds={expandedIds}
            onOpenNode={onOpenNode}
            onToggleExpand={onToggleExpand}
            onCreateChild={onCreateChild}
            onReorder={onReorder}
          />
        ))}
      </SortableContext>
    </DndContext>
  );
});

interface SortableTreeNodeProps {
  node: NavigationNode;
  depth: number;
  activeDocId: string;
  expandedIds: Set<string>;
  onOpenNode: (node: NavigationNode) => void;
  onToggleExpand: (nodeId: string, event: React.MouseEvent) => void;
  onCreateChild: (nodeId: string, event: React.MouseEvent) => void;
  onReorder: (
    parentId: string,
    items: NavigationNode[],
    fromIndex: number,
    toIndex: number
  ) => void;
}

const SortableTreeNode = observer(function SortableTreeNode({
  node,
  depth,
  activeDocId,
  expandedIds,
  onOpenNode,
  onToggleExpand,
  onCreateChild,
  onReorder,
}: SortableTreeNodeProps) {
  const { documents } = useStores();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: node.id });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : 1,
  };

  const hasChildren = (node.children?.length ?? 0) > 0;
  const isExpanded = expandedIds.has(node.id);
  const isActive = node.id === activeDocId;
  const title = documents.get(node.id)?.title || node.title || "未命名文档";

  return (
    <div ref={setNodeRef} style={style}>
      <TreeRow
        {...attributes}
        {...listeners}
        $depth={depth}
        $active={isActive}
        className={
          isActive
            ? "portal-soft-active portal-bar-active"
            : "portal-soft-hover"
        }
        onClick={() => onOpenNode(node)}
      >
        <TreeRowLabel>{title}</TreeRowLabel>
        <TreeRowActions>
          <HoverAddButton
            type="button"
            className="tree-add-btn"
            title="新建子文档"
            aria-label="新建子文档"
            onClick={(e) => onCreateChild(node.id, e)}
          >
            <PlusIcon size={12} />
          </HoverAddButton>
          {hasChildren && (
            <ChevronButton
              type="button"
              title={isExpanded ? "收起" : "展开"}
              aria-label={isExpanded ? "收起子文档" : "展开子文档"}
              onClick={(e) => onToggleExpand(node.id, e)}
            >
              <ChevronIcon size={12} rotated={isExpanded} />
            </ChevronButton>
          )}
        </TreeRowActions>
      </TreeRow>

      {hasChildren && isExpanded && (
        <SiblingTreeGroup
          parentId={node.id}
          nodes={node.children}
          depth={depth + 1}
          activeDocId={activeDocId}
          expandedIds={expandedIds}
          onOpenNode={onOpenNode}
          onToggleExpand={onToggleExpand}
          onCreateChild={onCreateChild}
          onReorder={onReorder}
        />
      )}
    </div>
  );
});

const MobileBackdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(0, 0, 0, 0.4);

  @media (min-width: 768px) {
    display: none;
  }
`;

const Aside = styled.aside<{
  $desktopWidth: number;
  $desktopCollapsed: boolean;
  $mobileOpen: boolean;
}>`
  position: fixed;
  top: 0;
  bottom: 0;
  left: 0;
  z-index: 50;
  display: ${({ $mobileOpen }) => ($mobileOpen ? "flex" : "none")};
  flex-direction: column;
  width: 268px;
  background: var(--sidebar);
  border-right: 1px solid var(--border);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25);

  @media (min-width: 768px) {
    position: relative;
    z-index: auto;
    display: ${({ $desktopCollapsed }) => ($desktopCollapsed ? "none" : "flex")};
    flex-shrink: 0;
    width: ${({ $desktopWidth }) => `${$desktopWidth}px`};
    box-shadow: none;
  }
`;

const UnitHeaderBlock = styled.div`
  flex-shrink: 0;
  padding: 10px 10px 8px;
`;

const UnitTitleRow = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 7px 10px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--foreground);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
`;

const UnitTitleText = styled.span`
  min-width: 0;
  flex: 1;
  font-size: 15.5px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const AddChildIconBtn = styled.button`
  flex-shrink: 0;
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

const TreeDivider = styled.div`
  flex-shrink: 0;
  height: 1px;
  margin: 0 12px 6px;
  background: var(--card-border);
`;

const TreeScroll = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 2px 10px 12px;
`;

const TreeRow = styled.div<{ $depth: number; $active: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  height: 32px;
  padding-left: ${({ $depth }) => `${16 + $depth * 14}px`};
  padding-right: 6px;
  border-radius: 6px;
  font-size: 13.5px;
  font-weight: ${({ $active }) => ($active ? 500 : 400)};
  color: ${({ $active }) =>
    $active ? "var(--foreground)" : "var(--muted-foreground)"};
  cursor: pointer;
  user-select: none;

  .tree-add-btn {
    opacity: 0;
    transition: opacity 0.1s ease;
  }

  &:hover .tree-add-btn {
    opacity: 1;
  }
`;

const TreeRowLabel = styled.span`
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const TreeRowActions = styled.span`
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 2px;
`;

const HoverAddButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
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

const ChevronButton = styled(HoverAddButton)`
  opacity: 0.75;
`;

const SiblingsSection = styled.div`
  flex-shrink: 0;
  max-height: 34%;
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--border);
  padding: 10px;
`;

const SiblingsHeading = styled.div`
  padding: 0 8px 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted-foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const SiblingsList = styled.div`
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const SiblingRow = styled.button`
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--muted-foreground);
  font-size: 13px;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ResizerHandle = styled.div<{ $active: boolean }>`
  display: none;

  @media (min-width: 768px) {
    display: block;
    position: absolute;
    top: 0;
    bottom: 0;
    right: -3px;
    width: 6px;
    z-index: 5;
    cursor: col-resize;
    background: ${({ $active }) =>
      $active
        ? "color-mix(in srgb, var(--primary) 35%, transparent)"
        : "transparent"};

    &:hover {
      background: color-mix(in srgb, var(--primary) 35%, transparent);
    }
  }
`;
