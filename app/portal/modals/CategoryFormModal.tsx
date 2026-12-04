import * as React from "react";
import { toast } from "sonner";
import { ProsemirrorDataHelper } from "@shared/utils/ProsemirrorDataHelper";
import type Document from "~/models/Document";
import useStores from "~/hooks/useStores";
import { getCategoryDescription } from "../utils/hierarchy";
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

interface CategoryFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionId: string;
  categoryDoc?: Document;
  onSaved?: (categoryDoc: Document) => void;
}

/**
 * Create/Edit Category modal. Stores the optional category description in
 * `summary` (keeping newly created empty categories' body empty so FR-006
 * does not misclassify them as flat Knowledge Units).
 *
 * @param props Modal open state, parent collectionId, optional existing category doc, and callback.
 * @returns CategoryFormModal component.
 */
export function CategoryFormModal({
  open,
  onOpenChange,
  collectionId,
  categoryDoc,
  onSaved,
}: CategoryFormModalProps) {
  const { documents } = useStores();
  const [name, setName] = React.useState(categoryDoc?.title ?? "");
  const [description, setDescription] = React.useState(
    getCategoryDescription(categoryDoc)
  );
  const [submitting, setSubmitting] = React.useState(false);
  const nameRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) {
      return;
    }

    setName(categoryDoc?.title ?? "");
    setDescription(getCategoryDescription(categoryDoc));
  }, [categoryDoc, open]);

  const handleSubmit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("请填写分类名称");
      nameRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const trimmedDesc = description.trim();
      let saved: Document;
      if (categoryDoc) {
        await categoryDoc.save({
          title: trimmedName,
          summary: trimmedDesc || null,
        });
        saved = categoryDoc;
      } else {
        saved = await documents.create(
          {
            title: trimmedName,
            collectionId,
            data: ProsemirrorDataHelper.getEmpty(),
          },
          { publish: true }
        );
        if (trimmedDesc) {
          await saved.save({ summary: trimmedDesc });
        }
      }

      toast.success(categoryDoc ? "已更新分类" : "已新建分类");
      onOpenChange(false);
      onSaved?.(saved);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存分类失败");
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
      title={categoryDoc ? "编辑分类" : "新建分类"}
    >
      <ModalForm onSubmit={handleSubmit}>
        <FieldLabel>
          名称
          <TextInput
            ref={nameRef}
            autoFocus
            value={name}
            placeholder="例如：基础概念、运维手册"
            onChange={(e) => setName(e.target.value)}
          />
        </FieldLabel>
        <FieldLabel>
          说明
          <TextArea
            rows={3}
            value={description}
            placeholder="简短介绍该分类下包含的知识主题（可选）"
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
