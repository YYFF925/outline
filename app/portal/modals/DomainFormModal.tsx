import * as React from "react";
import { toast } from "sonner";
import { ProsemirrorDataHelper } from "@shared/utils/ProsemirrorDataHelper";
import type { ProsemirrorData } from "@shared/types";
import type Collection from "~/models/Collection";
import useStores from "~/hooks/useStores";
import { getPortalDomainIcon } from "../utils/hierarchy";
import { extractPlainTextFromProsemirror } from "../utils/tree";
import {
  FieldLabel,
  ModalFooter,
  ModalForm,
  PortalModalShell,
  PrimaryButton,
  SecondaryButton,
  TextArea,
  TextInput,
} from "./PortalModalShell";

interface DomainFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collection?: Collection;
  onSaved?: (collection: Collection) => void;
}

function textToProsemirrorData(text: string): ProsemirrorData {
  const trimmed = text.trim();
  if (!trimmed) {
    return ProsemirrorDataHelper.getEmpty();
  }

  return {
    type: "doc",
    content: trimmed.split(/\r?\n/).map((line) => ({
      type: "paragraph",
      content: line ? [{ type: "text", text: line }] : [],
    })),
  };
}

/**
 * Create/Edit Domain (Collection) modal with Emoji icon (default `📁`),
 * required name validation, and optional description stored in `collection.data`.
 *
 * @param props Modal state, optional existing Collection, and save callback.
 * @returns DomainFormModal component.
 */
export function DomainFormModal({
  open,
  onOpenChange,
  collection,
  onSaved,
}: DomainFormModalProps) {
  const { collections } = useStores();
  const [icon, setIcon] = React.useState(getPortalDomainIcon(collection?.icon));
  const [name, setName] = React.useState(collection?.name ?? "");
  const [description, setDescription] = React.useState(
    extractPlainTextFromProsemirror(collection?.data, 500)
  );
  const [submitting, setSubmitting] = React.useState(false);
  const nameRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) {
      return;
    }

    setIcon(getPortalDomainIcon(collection?.icon));
    setName(collection?.name ?? "");
    setDescription(extractPlainTextFromProsemirror(collection?.data, 500));
  }, [collection, open]);

  const handleSubmit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("请填写领域名称");
      nameRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const dataPayload = textToProsemirrorData(description);
      const saved = collection
        ? await collections.update({
            id: collection.id,
            name: trimmedName,
            icon: icon.trim() || "📁",
            data: dataPayload,
          })
        : await collections.create({
            name: trimmedName,
            icon: icon.trim() || "📁",
            data: dataPayload,
          });

      toast.success(collection ? "已更新领域" : "已新建领域");
      onOpenChange(false);
      onSaved?.(saved);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存领域失败");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTextAreaKeyDown = (
    event: React.KeyboardEvent<HTMLTextAreaElement>
  ) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      void handleSubmit();
    }
  };

  return (
    <PortalModalShell
      open={open}
      onOpenChange={onOpenChange}
      title={collection ? "编辑领域" : "新建领域"}
    >
      <ModalForm onSubmit={handleSubmit}>
        <FieldLabel>
          图标（Emoji）
          <TextInput
            value={icon}
            maxLength={8}
            placeholder="📁"
            onChange={(e) => setIcon(e.target.value)}
          />
        </FieldLabel>
        <FieldLabel>
          名称
          <TextInput
            ref={nameRef}
            autoFocus
            value={name}
            placeholder="例如：工程架构、产品设计"
            onChange={(e) => setName(e.target.value)}
          />
        </FieldLabel>
        <FieldLabel>
          简介
          <TextArea
            rows={3}
            value={description}
            placeholder="简短介绍这个领域的知识范围（可选）"
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={handleTextAreaKeyDown}
          />
        </FieldLabel>
        <ModalFooter>
          <SecondaryButton type="button" onClick={() => onOpenChange(false)}>
            取消
          </SecondaryButton>
          <PrimaryButton type="submit" disabled={submitting}>
            {submitting ? "保存中…" : "保存"}
          </PrimaryButton>
        </ModalFooter>
      </ModalForm>
    </PortalModalShell>
  );
}
