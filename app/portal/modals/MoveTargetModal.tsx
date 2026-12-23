import { observer } from "mobx-react";
import * as React from "react";
import { toast } from "sonner";
import type Document from "~/models/Document";
import useStores from "~/hooks/useStores";
import {
  classifyCollectionRoots,
  getPortalDomainIcon,
} from "../utils/hierarchy";
import {
  FieldLabel,
  ModalFooter,
  ModalForm,
  PortalModalShell,
  PrimaryButton,
  SecondaryButton,
  SelectInput,
} from "./PortalModalShell";

interface MoveOption {
  value: string;
  collectionId: string;
  parentDocumentId: string;
  label: string;
}

interface MoveTargetModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: Document | null;
  mode: "unit-to-category" | "doc-to-unit";
  onMoved?: (collectionId: string, parentDocumentId: string) => void;
}

/**
 * Modal for moving a Knowledge Unit across Categories or moving an internal
 * document to another Knowledge Unit via `documents.move`.
 *
 * @param props Modal state, document, move mode, and completion callback.
 * @returns MoveTargetModal component.
 */
export const MoveTargetModal = observer(function MoveTargetModal({
  open,
  onOpenChange,
  document,
  mode,
  onMoved,
}: MoveTargetModalProps) {
  const { collections, documents } = useStores();
  const [selectedValue, setSelectedValue] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      return;
    }

    void collections.fetchAll.ifNeeded().then(() =>
      Promise.all(
        collections.allActive.map(async (col) => {
          await col.fetchDocuments();
          await documents.fetchPage({ collectionId: col.id, limit: 100 });
        })
      )
    );
  }, [collections, documents, open]);

  const options: MoveOption[] = React.useMemo(() => {
    if (!document) {
      return [];
    }

    const docsById = new Map<string, Document>();
    for (const doc of documents.all) {
      docsById.set(doc.id, doc);
    }

    const result: MoveOption[] = [];
    for (const col of collections.allActive) {
      const rootNodes = col.sortedDocuments ?? col.documents ?? [];
      const { categories } = classifyCollectionRoots(rootNodes, docsById);
      const iconPrefix = `${getPortalDomainIcon(col.icon)} `;

      if (mode === "unit-to-category") {
        if (col.id !== document.collectionId) {
          continue;
        }
        for (const cat of categories) {
          if (cat.isVirtual || cat.id === document.id) {
            continue;
          }
          result.push({
            value: `${col.id}::${cat.id}`,
            collectionId: col.id,
            parentDocumentId: cat.id,
            label: cat.title,
          });
        }
      } else {
        for (const cat of categories) {
          for (const unit of cat.units) {
            if (unit.node.id === document.id) {
              continue;
            }
            result.push({
              value: `${col.id}::${unit.node.id}`,
              collectionId: col.id,
              parentDocumentId: unit.node.id,
              label: `${iconPrefix}${col.name} / ${cat.title} / ${unit.node.title}`,
            });
          }
        }
      }
    }
    return result;
  }, [collections.allActive, document, documents.all, mode]);

  React.useEffect(() => {
    if (!open || options.length === 0) {
      return;
    }

    const current = options.find(
      (o) => o.parentDocumentId === document?.parentDocumentId
    );
    setSelectedValue(current?.value ?? options[0].value);
  }, [document?.parentDocumentId, open, options]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!document) {
      return;
    }

    const target = options.find((o) => o.value === selectedValue);
    if (!target) {
      toast.error("没有可选的目标位置");
      return;
    }

    setSubmitting(true);
    try {
      await documents.move({
        documentId: document.id,
        collectionId: target.collectionId,
        parentDocumentId: target.parentDocumentId,
      });
      await collections
        .get(target.collectionId)
        ?.fetchDocuments({ force: true });
      if (
        document.collectionId &&
        document.collectionId !== target.collectionId
      ) {
        await collections
          .get(document.collectionId)
          ?.fetchDocuments({ force: true });
      }
      toast.success("已移动");
      onOpenChange(false);
      onMoved?.(target.collectionId, target.parentDocumentId);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "移动失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalModalShell
      open={open}
      onOpenChange={onOpenChange}
      title={mode === "unit-to-category" ? "移动知识单元" : "移动文档"}
    >
      <ModalForm onSubmit={handleSubmit}>
        <FieldLabel>
          {mode === "unit-to-category" ? "目标分类" : "目标知识单元"}
          <SelectInput
            value={selectedValue}
            disabled={options.length === 0}
            onChange={(e) => setSelectedValue(e.target.value)}
          >
            {options.length === 0 ? (
              <option value="">暂无可用目标</option>
            ) : (
              options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))
            )}
          </SelectInput>
        </FieldLabel>
        <ModalFooter>
          <SecondaryButton type="button" onClick={() => onOpenChange(false)}>
            取消
          </SecondaryButton>
          <PrimaryButton
            type="submit"
            disabled={submitting || options.length === 0}
          >
            {submitting ? "移动中…" : "确认移动"}
          </PrimaryButton>
        </ModalFooter>
      </ModalForm>
    </PortalModalShell>
  );
});
