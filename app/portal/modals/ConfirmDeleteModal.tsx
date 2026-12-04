import { useState } from "react";
import styled from "styled-components";
import {
  DangerButton,
  ModalBody,
  ModalFooter,
  PortalModalShell,
  SecondaryButton,
} from "./PortalModalShell";

interface ConfirmDeleteModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => Promise<void> | void;
}

/**
 * Confirmation modal for destructive portal actions (moving subtrees to Trash,
 * permanent deletion, or emptying Trash).
 *
 * @param props Modal state, descriptive message, and confirmation handler.
 * @returns ConfirmDeleteModal component.
 */
export function ConfirmDeleteModal({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "确认删除",
  onConfirm,
}: ConfirmDeleteModalProps) {
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalModalShell open={open} onOpenChange={onOpenChange} title={title}>
      <ModalBody>
        <Message>{description}</Message>
        <ModalFooter>
          <SecondaryButton type="button" onClick={() => onOpenChange(false)}>
            取消
          </SecondaryButton>
          <DangerButton
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
          >
            {submitting ? "处理中…" : confirmLabel}
          </DangerButton>
        </ModalFooter>
      </ModalBody>
    </PortalModalShell>
  );
}

const Message = styled.p`
  margin: 0 0 18px;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--muted-foreground);
`;
