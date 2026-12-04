import * as Dialog from "@radix-ui/react-dialog";
import * as React from "react";
import styled from "styled-components";

interface PortalModalShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  maxWidth?: string;
  children: React.ReactNode;
}

/**
 * Accessible Radix Dialog shell styled to match the prototype modal layout
 * (`pt-[14vh]`, `max-w-md`, `--card` surface, `--border` frame).
 *
 * @param props Modal open state, title, and children.
 * @returns Styled Radix Dialog element.
 */
export function PortalModalShell({
  open,
  onOpenChange,
  title,
  maxWidth = "448px",
  children,
}: PortalModalShellProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Overlay />
        <Positioner>
          <Content $maxWidth={maxWidth}>
            <Header>
              <Title>{title}</Title>
              <CloseButton type="button" aria-label="关闭">
                ×
              </CloseButton>
            </Header>
            {children}
          </Content>
        </Positioner>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const ModalForm = styled.form`
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 20px 20px;
`;

export const ModalBody = styled.div`
  padding: 16px 20px 20px;
`;

export const FieldLabel = styled.label`
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--muted-foreground);
`;

export const TextInput = styled.input`
  height: 36px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--background);
  color: var(--foreground);
  font-size: 13.5px;
  font-family: inherit;
  outline: none;

  &:focus {
    border-color: var(--primary);
  }
`;

export const TextArea = styled.textarea`
  padding: 8px 11px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--background);
  color: var(--foreground);
  font-size: 13.5px;
  font-family: inherit;
  line-height: 1.5;
  resize: vertical;
  outline: none;

  &:focus {
    border-color: var(--primary);
  }
`;

export const SelectInput = styled.select`
  height: 36px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--background);
  color: var(--foreground);
  font-size: 13.5px;
  font-family: inherit;
  outline: none;

  &:focus {
    border-color: var(--primary);
  }
`;

export const ModalFooter = styled.div`
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
`;

export const SecondaryButton = styled.button`
  height: 32px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--background);
  color: var(--foreground);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;

  &:hover {
    background: color-mix(in srgb, var(--foreground) 5%, transparent);
  }
`;

export const PrimaryButton = styled.button`
  height: 32px;
  padding: 0 14px;
  border-radius: 7px;
  border: none;
  background: var(--primary);
  color: var(--primary-foreground);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

export const DangerButton = styled(PrimaryButton)`
  background: var(--portal-danger-bg);
`;

const Overlay = styled(Dialog.Overlay)`
  position: fixed;
  inset: 0;
  z-index: 50;
  background: rgba(0, 0, 0, 0.45);
`;

const Positioner = styled.div`
  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding: 14vh 16px 24px;
  pointer-events: none;
`;

const Content = styled(Dialog.Content)<{ $maxWidth: string }>`
  pointer-events: auto;
  width: 100%;
  max-width: ${({ $maxWidth }) => $maxWidth};
  background: var(--card);
  color: var(--foreground);
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25);
  overflow: hidden;
  outline: none;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  border-bottom: 1px solid var(--card-border);
`;

const Title = styled(Dialog.Title)`
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--foreground);
`;

const CloseButton = styled(Dialog.Close)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--muted-foreground);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;

  &:hover {
    background: color-mix(in srgb, var(--foreground) 7%, transparent);
    color: var(--foreground);
  }
`;
