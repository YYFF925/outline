import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as ContextMenu from "@radix-ui/react-context-menu";
import * as React from "react";
import styled, { css } from "styled-components";

export interface PortalMenuItem {
  type?: "item" | "separator";
  id: string;
  label?: string;
  hint?: string | number;
  checked?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
}

interface PortalDropdownMenuProps {
  trigger: React.ReactNode;
  items: PortalMenuItem[];
  align?: "start" | "center" | "end";
  sideOffset?: number;
  onTriggerClick?: (event: React.MouseEvent) => void;
}

/**
 * Popover dropdown menu styled to match the prototype menu surface (`z-index: 70`,
 * `--card` background, `--border`, low-saturation hover, and optional check/hint/danger states).
 *
 * @param props Trigger element, menu items, and alignment options.
 * @returns PortalDropdownMenu component.
 */
export function PortalDropdownMenu({
  trigger,
  items,
  align = "end",
  sideOffset = 6,
  onTriggerClick,
}: PortalDropdownMenuProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild onClick={onTriggerClick}>
        {trigger}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownContent
          align={align}
          sideOffset={sideOffset}
          onClick={(e) => e.stopPropagation()}
        >
          {items.map((item) =>
            item.type === "separator" ? (
              <DropdownSeparator key={item.id} />
            ) : (
              <DropdownItem
                key={item.id}
                disabled={item.disabled}
                $danger={!!item.danger}
                onSelect={() => item.onSelect?.()}
              >
                <ItemLabel>{item.label}</ItemLabel>
                {item.checked !== undefined && (
                  <ItemMeta>{item.checked ? "✓" : ""}</ItemMeta>
                )}
                {item.hint !== undefined && <ItemMeta>{item.hint}</ItemMeta>}
              </DropdownItem>
            )
          )}
        </DropdownContent>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

interface PortalContextMenuProps {
  children: React.ReactNode;
  items: PortalMenuItem[];
}

/**
 * Right-click context menu wrapper styled consistently with `PortalDropdownMenu`.
 *
 * @param props Trigger target children and menu items.
 * @returns PortalContextMenu component.
 */
export function PortalContextMenu({ children, items }: PortalContextMenuProps) {
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextContent onClick={(e) => e.stopPropagation()}>
          {items.map((item) =>
            item.type === "separator" ? (
              <ContextSeparator key={item.id} />
            ) : (
              <ContextItem
                key={item.id}
                disabled={item.disabled}
                $danger={!!item.danger}
                onSelect={() => item.onSelect?.()}
              >
                <ItemLabel>{item.label}</ItemLabel>
                {item.hint !== undefined && <ItemMeta>{item.hint}</ItemMeta>}
              </ContextItem>
            )
          )}
        </ContextContent>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}

const menuSurfaceStyles = css`
  z-index: 70;
  min-width: 184px;
  padding: 5px;
  border-radius: 10px;
  background: var(--card);
  border: 1px solid var(--border);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.16);
  color: var(--foreground);
  font-family: var(--portal-font);
  outline: none;
`;

const menuItemStyles = css<{ $danger: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 6px 10px;
  border-radius: 6px;
  font-size: 13px;
  line-height: 1.4;
  color: ${({ $danger }) =>
    $danger ? "var(--portal-danger)" : "var(--foreground)"};
  cursor: pointer;
  user-select: none;
  outline: none;

  &[data-highlighted] {
    background: color-mix(in srgb, var(--foreground) 6%, transparent);
  }

  &[data-disabled] {
    opacity: 0.45;
    cursor: not-allowed;
  }
`;

const separatorStyles = css`
  height: 1px;
  margin: 4px 6px;
  background: var(--card-border);
`;

const DropdownContent = styled(DropdownMenu.Content)`
  ${menuSurfaceStyles}
`;

const ContextContent = styled(ContextMenu.Content)`
  ${menuSurfaceStyles}
`;

const DropdownItem = styled(DropdownMenu.Item)<{ $danger: boolean }>`
  ${menuItemStyles}
`;

const ContextItem = styled(ContextMenu.Item)<{ $danger: boolean }>`
  ${menuItemStyles}
`;

const DropdownSeparator = styled(DropdownMenu.Separator)`
  ${separatorStyles}
`;

const ContextSeparator = styled(ContextMenu.Separator)`
  ${separatorStyles}
`;

const ItemLabel = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const ItemMeta = styled.span`
  flex-shrink: 0;
  font-size: 12px;
  color: var(--muted-foreground);
`;
