import { observer } from "mobx-react";
import * as React from "react";
import { toast } from "sonner";
import type Document from "~/models/Document";
import { useComputed } from "~/hooks/useComputed";
import useStores from "~/hooks/useStores";
import { classifyCollectionRoots } from "../utils/hierarchy";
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
 * Modal for moving a Knowledge Unit across domains and categories or moving an internal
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
  const { collections, documents, policies } = useStores();
  const [selectedValue, setSelectedValue] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      return;
    }

    let active = true;
    const loadTargets = async () => {
      await collections.fetchAll.ifNeeded();
      if (!active) {
        return;
      }

      const results = await Promise.allSettled(
        collections.allActive.map(async (col) => {
          await col.fetchDocuments();

          // Only root documents are needed to distinguish categories from flat units.
          const limit = 100;
          for (let offset = 0; active; offset += limit) {
            const page = await documents.fetchPage({
              collectionId: col.id,
              parentDocumentId: null,
              limit,
              offset,
            });
            if (page.length < limit) {
              break;
            }
          }
        })
      );
      if (active && results.some((result) => result.status === "rejected")) {
        toast.error("部分领域加载失败，请重新打开移动窗口重试");
      }
    };

    void loadTargets().catch(() => {
      if (active) {
        toast.error("无法加载目标领域，请稍后重试");
      }
    });
    return () => {
      active = false;
    };
  }, [collections, documents, open]);

  const options = useComputed(() => {
    if (!open || !document) {
      return [];
    }

    const result: MoveOption[] = [];
    for (const col of collections.allActive) {
      const rootNodes = col.sortedDocuments ?? [];
      const { categories } = classifyCollectionRoots(rootNodes, documents.data);

      if (mode === "unit-to-category") {
        for (const cat of categories) {
          if (
            cat.isVirtual ||
            !cat.document ||
            cat.id === document.id ||
            cat.id === document.parentDocumentId ||
            !policies.abilities(cat.id).update
          ) {
            continue;
          }
          result.push({
            value: `${col.id}::${cat.id}`,
            collectionId: col.id,
            parentDocumentId: cat.id,
            label: `${col.name} / ${cat.title}`,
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
              label: `${col.name} / ${cat.title} / ${unit.node.title}`,
            });
          }
        }
      }
    }
    return result;
  }, [collections, document, documents, mode, open, policies]);

  const target =
    !selectedValue && mode === "doc-to-unit"
      ? (options.find(
          (o) => o.parentDocumentId === document?.parentDocumentId
        ) ?? options[0])
      : options.find((option) => option.value === selectedValue);
  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setSelectedValue("");
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!document || submitting) {
      return;
    }

    if (!target) {
      toast.error("没有可选的目标位置");
      return;
    }

    const source = document.collectionId
      ? collections.get(document.collectionId)
      : undefined;
    const destination = collections.get(target.collectionId);
    if (!destination) {
      toast.error("目标领域已不可用，请重新选择");
      return;
    }

    setSubmitting(true);
    try {
      await documents.move({
        documentId: document.id,
        collectionId: target.collectionId,
        parentDocumentId: target.parentDocumentId,
      });
      const affected =
        source && source.id !== destination.id
          ? [source, destination]
          : [destination];
      const refreshed = await Promise.allSettled(
        affected.map((collection) => collection.fetchDocuments({ force: true }))
      );
      if (refreshed.some((result) => result.status === "rejected")) {
        toast.warning("已移动，但目录刷新失败，请刷新页面");
      } else {
        toast.success(`已移动到「${target.label}」`);
      }
      handleOpenChange(false);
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
      onOpenChange={handleOpenChange}
      title={mode === "unit-to-category" ? "移动知识单元" : "移动文档"}
    >
      <ModalForm onSubmit={handleSubmit}>
        <FieldLabel>
          {mode === "unit-to-category" ? "目标领域 / 分类" : "目标知识单元"}
          <SelectInput
            value={target?.value ?? ""}
            disabled={submitting || options.length === 0}
            onChange={(e) => setSelectedValue(e.target.value)}
          >
            {(mode === "unit-to-category" || !options.length) && (
              <option value="" disabled>
                {options.length === 0 ? "暂无可用目标" : "请选择目标位置"}
              </option>
            )}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </SelectInput>
        </FieldLabel>
        {mode === "unit-to-category" &&
          target &&
          target.collectionId !== document?.collectionId && (
            <small>
              单元内的所有文档将一起移动，访问权限可能随目标领域改变。
            </small>
          )}
        <ModalFooter>
          <SecondaryButton
            type="button"
            onClick={() => handleOpenChange(false)}
          >
            取消
          </SecondaryButton>
          <PrimaryButton type="submit" disabled={submitting || !target}>
            {submitting ? "移动中…" : "确认移动"}
          </PrimaryButton>
        </ModalFooter>
      </ModalForm>
    </PortalModalShell>
  );
});
