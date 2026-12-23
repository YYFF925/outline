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

interface PublishTargetOption {
  value: string;
  collectionId: string;
  parentDocumentId: string;
  label: string;
}

interface PublishDraftModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: Document | null;
  onPublished?: (document: Document) => void;
}

/**
 * Modal for assigning an orphan or pre-assigned draft to a target Knowledge
 * Unit and publishing it into the unit tree.
 *
 * @param props Modal open state, draft document, and completion callback.
 * @returns PublishDraftModal component.
 */
export const PublishDraftModal = observer(function PublishDraftModal({
  open,
  onOpenChange,
  document,
  onPublished,
}: PublishDraftModalProps) {
  const { collections, documents } = useStores();
  const [selectedValue, setSelectedValue] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [loadingTargets, setLoadingTargets] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      return;
    }

    let cancelled = false;
    const loadAll = async () => {
      setLoadingTargets(true);
      try {
        await collections.fetchAll.ifNeeded();
        await Promise.all(
          collections.allActive.map(async (col) => {
            await col.fetchDocuments();
            await documents.fetchPage({ collectionId: col.id, limit: 100 });
          })
        );
      } finally {
        if (!cancelled) {
          setLoadingTargets(false);
        }
      }
    };
    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [collections, documents, open]);

  const options: PublishTargetOption[] = React.useMemo(() => {
    const docsById = new Map<string, Document>();
    for (const doc of documents.all) {
      docsById.set(doc.id, doc);
    }

    const result: PublishTargetOption[] = [];
    for (const col of collections.allActive) {
      const rootNodes = col.sortedDocuments ?? col.documents ?? [];
      const { categories } = classifyCollectionRoots(rootNodes, docsById);
      for (const cat of categories) {
        for (const unit of cat.units) {
          const iconPrefix = `${getPortalDomainIcon(col.icon)} `;
          result.push({
            value: `${col.id}::${unit.node.id}`,
            collectionId: col.id,
            parentDocumentId: unit.node.id,
            label: `${iconPrefix}${col.name} / ${cat.title} / ${unit.node.title}`,
          });
        }
      }
    }
    return result;
  }, [collections.allActive, documents.all]);

  React.useEffect(() => {
    if (!open || options.length === 0) {
      return;
    }

    const preset = options.find(
      (opt) =>
        opt.parentDocumentId === document?.parentDocumentId ||
        (document?.collectionId && opt.collectionId === document.collectionId)
    );
    setSelectedValue(preset?.value ?? options[0].value);
  }, [document?.collectionId, document?.parentDocumentId, open, options]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!document) {
      return;
    }

    const target = options.find((opt) => opt.value === selectedValue);
    if (!target) {
      toast.error("暂无可发布的目标知识单元");
      return;
    }

    setSubmitting(true);
    try {
      const previousCollectionId = document.collectionId;
      await documents.move({
        documentId: document.id,
        collectionId: target.collectionId,
        parentDocumentId: target.parentDocumentId,
      });
      await document.save(
        {
          collectionId: target.collectionId,
          parentDocumentId: target.parentDocumentId,
        },
        { publish: true }
      );
      await collections.get(target.collectionId)?.fetchDocuments({
        force: true,
      });
      if (
        previousCollectionId &&
        previousCollectionId !== target.collectionId
      ) {
        await collections
          .get(previousCollectionId)
          ?.fetchDocuments({ force: true });
      }
      toast.success("已归类并发布");
      onOpenChange(false);
      onPublished?.(document);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "发布草稿失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PortalModalShell
      open={open}
      onOpenChange={onOpenChange}
      title="归类并发布"
    >
      <ModalForm onSubmit={handleSubmit}>
        <FieldLabel>
          目标知识单元
          <SelectInput
            value={selectedValue}
            disabled={loadingTargets || options.length === 0}
            onChange={(e) => setSelectedValue(e.target.value)}
          >
            {options.length === 0 ? (
              <option value="">
                {loadingTargets
                  ? "正在加载知识单元…"
                  : "暂无可发布的目标知识单元"}
              </option>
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
            disabled={submitting || loadingTargets || options.length === 0}
          >
            {submitting ? "发布中…" : "确认发布"}
          </PrimaryButton>
        </ModalFooter>
      </ModalForm>
    </PortalModalShell>
  );
});
