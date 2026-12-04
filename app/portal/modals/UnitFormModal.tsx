import * as React from "react";
import { toast } from "sonner";
import { UserPreference } from "@shared/types";
import { ProsemirrorDataHelper } from "@shared/utils/ProsemirrorDataHelper";
import { DocumentValidation } from "@shared/validations";
import type Document from "~/models/Document";
import useStores from "~/hooks/useStores";
import history from "~/utils/history";
import {
  VIRTUAL_DEFAULT_CATEGORY_ID,
  type PortalCategory,
} from "../utils/hierarchy";
import { promoteVirtualDefaultCategory } from "../utils/reorder";
import {
  FieldLabel,
  ModalFooter,
  ModalForm,
  PortalModalShell,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
  TextArea,
  TextInput,
} from "./PortalModalShell";

interface UnitFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionId: string;
  categories: PortalCategory[];
  defaultCategoryId?: string;
  unitDoc?: Document;
  onSaved?: (unitDoc: Document, targetCategoryId: string) => void;
}

/**
 * Create/Edit Knowledge Unit modal supporting independent `summary` editing
 * (max 1000 characters), category assignment, automatic promotion of the
 * virtual `"默认"` category on create, and direct entry into the unit homepage
 * with body focused.
 *
 * @param props Modal open state, domain categories, optional unit document, and callback.
 * @returns UnitFormModal component.
 */
export function UnitFormModal({
  open,
  onOpenChange,
  collectionId,
  categories,
  defaultCategoryId,
  unitDoc,
  onSaved,
}: UnitFormModalProps) {
  const { auth, documents, collections } = useStores();
  const [title, setTitle] = React.useState(unitDoc?.title ?? "");
  const [summary, setSummary] = React.useState(unitDoc?.summary ?? "");
  const [categoryId, setCategoryId] = React.useState(
    defaultCategoryId ?? categories[0]?.id ?? ""
  );
  const [submitting, setSubmitting] = React.useState(false);
  const titleRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!open) {
      return;
    }

    setTitle(unitDoc?.title ?? "");
    setSummary(unitDoc?.summary ?? "");
    setCategoryId(
      unitDoc?.parentDocumentId ?? defaultCategoryId ?? categories[0]?.id ?? ""
    );
  }, [categories, defaultCategoryId, open, unitDoc]);

  const handleSubmit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      toast.error("请填写知识单元名称");
      titleRef.current?.focus();
      return;
    }

    const trimmedSummary = summary.trim();
    if (trimmedSummary.length > DocumentValidation.maxSummaryLength) {
      toast.error(
        `简介长度不能超过 ${DocumentValidation.maxSummaryLength} 个字符`
      );
      return;
    }

    const defaultFullWidth = Boolean(
      auth.user?.getPreference(UserPreference.FullWidthDocuments, false)
    );

    setSubmitting(true);
    try {
      if (unitDoc) {
        const previousParentId = unitDoc.parentDocumentId ?? "";
        await unitDoc.save({
          title: trimmedTitle,
          summary: trimmedSummary || null,
        });

        let finalCategoryId = categoryId;
        if (
          categoryId &&
          categoryId !== VIRTUAL_DEFAULT_CATEGORY_ID &&
          categoryId !== previousParentId
        ) {
          await documents.move({
            documentId: unitDoc.id,
            collectionId,
            parentDocumentId: categoryId,
          });
        } else if (!categoryId && previousParentId) {
          finalCategoryId = previousParentId;
        }

        const col = collections.get(collectionId);
        await col?.fetchDocuments({ force: true });
        toast.success("已更新知识单元");
        onOpenChange(false);
        onSaved?.(unitDoc, finalCategoryId);
        return;
      }

      if (categoryId === VIRTUAL_DEFAULT_CATEGORY_ID) {
        const promoted = await promoteVirtualDefaultCategory({
          collectionId,
          unitTitle: trimmedTitle,
          unitSummary: trimmedSummary,
          fullWidth: defaultFullWidth,
          existingCategories: categories,
          services: {
            createDocument: (params) =>
              documents.create(params, { publish: true }),
            moveDocument: (params) => documents.move(params),
          },
        });
        const col = collections.get(collectionId);
        await col?.fetchDocuments({ force: true });
        if (promoted.migrationErrors > 0) {
          toast.warning("已创建单元，部分旧文档迁移未完成");
        } else {
          toast.success("已新建知识单元");
        }
        onOpenChange(false);
        onSaved?.(promoted.unitDocument, promoted.categoryId);
        history.push(promoted.unitDocument.path, { focusBody: true });
        return;
      }

      const targetCategoryId =
        categoryId || categories.find((c) => !c.isVirtual)?.id;
      if (!targetCategoryId) {
        toast.error("请先新建分类");
        return;
      }

      const created = await documents.create(
        {
          title: trimmedTitle,
          collectionId,
          parentDocumentId: targetCategoryId,
          data: ProsemirrorDataHelper.getEmpty(),
          fullWidth: defaultFullWidth,
        },
        { publish: true }
      );
      if (trimmedSummary) {
        await created.save({ summary: trimmedSummary });
      }
      const col = collections.get(collectionId);
      await col?.fetchDocuments({ force: true });
      toast.success("已新建知识单元");
      onOpenChange(false);
      onSaved?.(created, targetCategoryId);
      history.push(created.path, { focusBody: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存知识单元失败");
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

  const selectableCategories = unitDoc
    ? categories.filter((c) => !c.isVirtual)
    : categories;

  return (
    <PortalModalShell
      open={open}
      onOpenChange={onOpenChange}
      title={unitDoc ? "编辑知识单元" : "新建知识单元"}
    >
      <ModalForm onSubmit={handleSubmit}>
        <FieldLabel>
          名称
          <TextInput
            ref={titleRef}
            autoFocus
            value={title}
            placeholder="例如：TypeScript 类型系统、Nginx 配置指南"
            onChange={(e) => setTitle(e.target.value)}
          />
        </FieldLabel>
        <FieldLabel>
          独立简介（可选）
          <TextArea
            rows={3}
            maxLength={DocumentValidation.maxSummaryLength}
            value={summary}
            placeholder="简短描述这个知识单元的内容，仅展示在卡片上"
            onChange={(e) => setSummary(e.target.value)}
            onKeyDown={handleTextAreaKeyDown}
          />
        </FieldLabel>
        {selectableCategories.length > 0 && (
          <FieldLabel>
            所属分类
            <SelectInput
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {selectableCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.title}
                </option>
              ))}
            </SelectInput>
          </FieldLabel>
        )}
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
