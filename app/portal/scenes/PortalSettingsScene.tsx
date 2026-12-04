import { observer } from "mobx-react";
import * as React from "react";
import { toast } from "sonner";
import styled from "styled-components";
import { FileOperationFormat, UserPreference } from "@shared/types";
import { Theme } from "~/stores/UiStore";
import useStores from "~/hooks/useStores";
import history from "~/utils/history";
import { homePath } from "~/utils/routeHelpers";
import { usePortalShell } from "../PortalContext";

/**
 * Centered single-column Personal Settings view (`/settings`) restricted to
 * Display Name, Dark Mode, Seamless Edit read-only status, Default Full-Width
 * Reading, and Full Knowledge Base Markdown Export.
 */
export const PortalSettingsScene = observer(function PortalSettingsScene() {
  const { auth, ui, collections } = useStores();
  const portal = usePortalShell();
  const user = auth.user;
  const [displayName, setDisplayName] = React.useState(user?.name ?? "");
  const [savingName, setSavingName] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);

  React.useEffect(() => {
    setDisplayName(user?.name ?? "");
  }, [user?.name]);

  React.useEffect(() => {
    portal.setActiveDomainId(null);
    portal.setSubbarAutoHideDocKey(null);
    portal.setPaletteContextCommand(null);
    portal.setSubbarConfig({
      visible: true,
      breadcrumbs: [
        {
          id: "home",
          label: "首页",
          onClick: () => history.push(homePath()),
        },
        { id: "settings", label: "设置" },
      ],
    });
  }, [portal]);

  const isDark = ui.resolvedTheme === Theme.Dark;
  const defaultFullWidth = Boolean(
    user?.getPreference(UserPreference.FullWidthDocuments, false)
  );

  const handleSaveName = async () => {
    const trimmed = displayName.trim();
    if (!user || !trimmed || trimmed === user.name) {
      return;
    }

    setSavingName(true);
    try {
      await user.save({ name: trimmed });
      toast.success("显示名称已更新");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "更新失败");
    } finally {
      setSavingName(false);
    }
  };

  const handleToggleDarkMode = () => {
    ui.setTheme(isDark ? Theme.Light : Theme.Dark);
  };

  const handleToggleDefaultFullWidth = async () => {
    if (!user) {
      return;
    }

    try {
      await user.savePreference(
        UserPreference.FullWidthDocuments,
        !defaultFullWidth
      );
      toast.success("已保存阅读宽度偏好");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存偏好失败");
    }
  };

  const handleExportAll = async () => {
    setExporting(true);
    try {
      const res = await collections.export({
        format: FileOperationFormat.MarkdownZip,
        includeAttachments: true,
        includePrivate: true,
      });
      const fileOpId = res?.data?.fileOperation?.id;
      if (fileOpId) {
        ui.showExportToast(fileOpId);
      } else {
        toast.success("已提交全库导出任务");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "导出失败");
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScrollStage>
      <Container>
        <PageTitle>设置</PageTitle>

        <SettingsGroup>
          <SettingRow>
            <SettingInfo>
              <SettingLabel>显示名称</SettingLabel>
              <SettingDesc>用于个人头像标识</SettingDesc>
            </SettingInfo>
            <NameForm>
              <NameInput
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                onBlur={() => void handleSaveName()}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleSaveName();
                  }
                }}
                disabled={savingName}
              />
            </NameForm>
          </SettingRow>

          <SettingRow>
            <SettingInfo>
              <SettingLabel>深色模式</SettingLabel>
              <SettingDesc>切换浅色或深色界面外观</SettingDesc>
            </SettingInfo>
            <ToggleButton
              type="button"
              role="switch"
              aria-checked={isDark}
              $on={isDark}
              onClick={handleToggleDarkMode}
            >
              <ToggleKnob $on={isDark} />
            </ToggleButton>
          </SettingRow>
        </SettingsGroup>

        <SettingsGroup>
          <SettingRow>
            <SettingInfo>
              <SettingLabel>阅读与编辑模式</SettingLabel>
              <SettingDesc>
                点击标题或正文即可原地无缝编辑并自动保存
              </SettingDesc>
            </SettingInfo>
            <StatusBadge>已开启</StatusBadge>
          </SettingRow>

          <SettingRow>
            <SettingInfo>
              <SettingLabel>默认全宽阅读</SettingLabel>
              <SettingDesc>新文档默认使用更宽的正文阅读区域</SettingDesc>
            </SettingInfo>
            <ToggleButton
              type="button"
              role="switch"
              aria-checked={defaultFullWidth}
              $on={defaultFullWidth}
              onClick={() => void handleToggleDefaultFullWidth()}
            >
              <ToggleKnob $on={defaultFullWidth} />
            </ToggleButton>
          </SettingRow>
        </SettingsGroup>

        <SettingsGroup>
          <SettingRow>
            <SettingInfo>
              <SettingLabel>导出个人知识库</SettingLabel>
              <SettingDesc>将全部领域与文档导出为 Markdown 压缩包</SettingDesc>
            </SettingInfo>
            <ActionButton
              type="button"
              disabled={exporting}
              onClick={() => void handleExportAll()}
            >
              {exporting ? "导出中…" : "导出全库 Markdown"}
            </ActionButton>
          </SettingRow>
        </SettingsGroup>
      </Container>
    </ScrollStage>
  );
});

const ScrollStage = styled.div`
  flex: 1;
  overflow-y: auto;
  background: var(--background);
`;

const Container = styled.div`
  max-width: 896px;
  margin: 0 auto;
  padding: 32px 20px;
  display: flex;
  flex-direction: column;
  gap: 24px;

  @media (min-width: 640px) {
    padding: 32px;
  }
`;

const PageTitle = styled.h1`
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--foreground);
`;

const SettingsGroup = styled.section`
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--card);
  overflow: hidden;
`;

const SettingRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--card-border);

  &:last-child {
    border-bottom: none;
  }
`;

const SettingInfo = styled.div`
  min-width: 0;
`;

const SettingLabel = styled.div`
  font-size: 14px;
  font-weight: 500;
  color: var(--foreground);
`;

const SettingDesc = styled.div`
  margin-top: 3px;
  font-size: 12.5px;
  color: var(--muted-foreground);
`;

const NameForm = styled.div`
  flex-shrink: 0;
`;

const NameInput = styled.input`
  width: 180px;
  height: 34px;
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

const ToggleButton = styled.button<{ $on: boolean }>`
  flex-shrink: 0;
  position: relative;
  width: 40px;
  height: 22px;
  padding: 0;
  border: none;
  border-radius: 9999px;
  background: ${({ $on }) => ($on ? "var(--primary)" : "var(--border)")};
  cursor: pointer;
  transition: background-color 0.15s ease;
`;

const ToggleKnob = styled.span<{ $on: boolean }>`
  position: absolute;
  top: 2px;
  left: ${({ $on }) => ($on ? "20px" : "2px")};
  width: 18px;
  height: 18px;
  border-radius: 9999px;
  background: #ffffff;
  transition: left 0.15s ease;
`;

const StatusBadge = styled.span`
  flex-shrink: 0;
  padding: 3px 10px;
  border-radius: 6px;
  background: var(--accent);
  font-size: 12px;
  color: var(--muted-foreground);
`;

const ActionButton = styled.button`
  flex-shrink: 0;
  height: 32px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--background);
  color: var(--foreground);
  font-size: 13px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: color-mix(in srgb, var(--foreground) 5%, transparent);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;
