import styled from "styled-components";
import { ModalBody, PortalModalShell } from "./PortalModalShell";

interface ShortcutsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SHORTCUT_ITEMS = [
  { keys: "⌘ K / Ctrl K", label: "打开全局搜索与命令面板" },
  { keys: "Ctrl . / ⌘ .", label: "收起或展开左侧边栏" },
  { keys: "?", label: "打开键盘快捷键说明" },
  { keys: "/", label: "在正文中插入块或链接到文档" },
  { keys: "↑ / ↓ / Enter", label: "在搜索或斜杠菜单中选择与确认" },
  { keys: "⌘ Enter / Ctrl Enter", label: "提交弹窗表单" },
  { keys: "Esc", label: "关闭当前弹窗、菜单、抽屉或面板" },
];

/**
 * Displays the 7-row keyboard shortcut reference modal triggered by `?` or the
 * avatar dropdown menu.
 *
 * @param props Modal open state.
 * @returns ShortcutsModal component.
 */
export function ShortcutsModal({ open, onOpenChange }: ShortcutsModalProps) {
  return (
    <PortalModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="键盘快捷键"
      maxWidth="460px"
    >
      <ModalBody>
        <List>
          {SHORTCUT_ITEMS.map((item) => (
            <Row key={item.keys}>
              <Label>{item.label}</Label>
              <Kbd>{item.keys}</Kbd>
            </Row>
          ))}
        </List>
      </ModalBody>
    </PortalModalShell>
  );
}

const List = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  font-size: 13px;
`;

const Label = styled.span`
  color: var(--foreground);
`;

const Kbd = styled.kbd`
  flex-shrink: 0;
  padding: 3px 8px;
  border-radius: 5px;
  background: var(--accent);
  border: 1px solid var(--border);
  font-family: var(--portal-mono);
  font-size: 11px;
  color: var(--muted-foreground);
`;
