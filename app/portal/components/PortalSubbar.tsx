import * as React from "react";
import styled from "styled-components";
import { ChevronIcon, SidebarToggleIcon } from "./PortalIcons";

export interface BreadcrumbPart {
  id: string;
  label: string;
  icon?: string | null;
  onClick?: () => void;
}

interface PortalSubbarProps {
  visible: boolean;
  hiddenByScroll?: boolean;
  breadcrumbs: BreadcrumbPart[];
  showSidebarToggle?: boolean;
  sidebarToggleMobileOnly?: boolean;
  onToggleSidebar?: () => void;
  rightSlot?: React.ReactNode;
}

/**
 * Context subbar (`44px`) rendered below the Topbar on non-home views, with
 * left sidebar/drawer toggle, clickable hyperlink breadcrumbs, right contextual
 * controls, and scroll auto-hide transition.
 *
 * @param props Visibility, breadcrumbs, toggle button, and right slot.
 * @returns PortalSubbar component or null when `visible` is false.
 */
export function PortalSubbar({
  visible,
  hiddenByScroll = false,
  breadcrumbs,
  showSidebarToggle = false,
  sidebarToggleMobileOnly = false,
  onToggleSidebar,
  rightSlot,
}: PortalSubbarProps) {
  if (!visible) {
    return null;
  }

  return (
    <SubbarRoot id="portal-subbar" $hidden={hiddenByScroll}>
      <LeftGroup>
        {showSidebarToggle && onToggleSidebar && (
          <ToggleButton
            type="button"
            $mobileOnly={sidebarToggleMobileOnly}
            onClick={onToggleSidebar}
            title="收起/展开侧栏 (Ctrl+.)"
            aria-label="收起或展开侧栏"
          >
            <SidebarToggleIcon />
          </ToggleButton>
        )}
        <Breadcrumbs aria-label="面包屑导航">
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1;
            const clickable = !isLast && Boolean(crumb.onClick);
            return (
              <React.Fragment key={crumb.id}>
                {index > 0 && <Separator>/</Separator>}
                {clickable ? (
                  <CrumbLink type="button" onClick={crumb.onClick}>
                    {crumb.icon ? <CrumbIcon>{crumb.icon}</CrumbIcon> : null}
                    <CrumbText>{crumb.label}</CrumbText>
                  </CrumbLink>
                ) : (
                  <CrumbCurrent $isLast={isLast}>
                    {crumb.icon ? <CrumbIcon>{crumb.icon}</CrumbIcon> : null}
                    <CrumbText>{crumb.label}</CrumbText>
                  </CrumbCurrent>
                )}
              </React.Fragment>
            );
          })}
        </Breadcrumbs>
      </LeftGroup>
      <RightGroup>{rightSlot}</RightGroup>
    </SubbarRoot>
  );
}

/**
 * Icon button helper for Subbar right-side controls matching `28x28px` prototype
 * dimensions.
 */
export const SubbarIconButton = styled.button<{ $active?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 6px;
  background: ${({ $active }) =>
    $active
      ? "color-mix(in srgb, var(--foreground) 8%, transparent)"
      : "transparent"};
  color: ${({ $active }) =>
    $active ? "var(--foreground)" : "var(--muted-foreground)"};
  cursor: pointer;

  &:hover {
    background: color-mix(in srgb, var(--foreground) 7%, transparent);
    color: var(--foreground);
  }
`;

export const SubbarActionButton = styled.button<{ $primary?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 11px;
  border-radius: 7px;
  border: ${({ $primary }) => ($primary ? "none" : "1px solid var(--border)")};
  background: ${({ $primary }) =>
    $primary ? "var(--primary)" : "var(--background)"};
  color: ${({ $primary }) =>
    $primary ? "var(--primary-foreground)" : "var(--foreground)"};
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;

  &:hover {
    opacity: ${({ $primary }) => ($primary ? 0.92 : 1)};
    background: ${({ $primary }) =>
      $primary
        ? "var(--primary)"
        : "color-mix(in srgb, var(--foreground) 5%, transparent)"};
  }
`;

const SubbarRoot = styled.div<{ $hidden: boolean }>`
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 44px;
  max-height: ${({ $hidden }) => ($hidden ? "0" : "44px")};
  padding: 0 12px;
  background: var(--background);
  border-bottom: 1px solid
    ${({ $hidden }) => ($hidden ? "transparent" : "var(--border)")};
  opacity: ${({ $hidden }) => ($hidden ? 0 : 1)};
  overflow: hidden;
  transition:
    max-height 0.2s ease,
    opacity 0.2s ease,
    border-bottom-color 0.2s ease;
`;

const LeftGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
`;

const ToggleButton = styled(SubbarIconButton)<{ $mobileOnly: boolean }>`
  flex-shrink: 0;
  @media (min-width: 768px) {
    display: ${({ $mobileOnly }) => ($mobileOnly ? "none" : "inline-flex")};
  }
`;

const Breadcrumbs = styled.nav`
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  font-size: 13px;
`;

const Separator = styled.span`
  flex-shrink: 0;
  color: var(--muted-foreground);
  opacity: 0.45;
  user-select: none;
`;

const CrumbLink = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  padding: 2px 3px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--muted-foreground);
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;

  &:hover {
    color: var(--link);
    text-decoration: underline;
    text-underline-offset: 4px;
  }
`;

const CrumbCurrent = styled.span<{ $isLast: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  padding: 2px 3px;
  color: ${({ $isLast }) =>
    $isLast ? "var(--foreground)" : "var(--muted-foreground)"};
  font-weight: ${({ $isLast }) => ($isLast ? 500 : 400)};
`;

const CrumbIcon = styled.span`
  flex-shrink: 0;
  font-size: 13px;
`;

const CrumbText = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 220px;
`;

const RightGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
`;

export { ChevronIcon };
