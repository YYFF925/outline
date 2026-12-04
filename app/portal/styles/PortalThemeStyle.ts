import { createGlobalStyle } from "styled-components";

interface Props {
  isDark: boolean;
}

/**
 * Injects the personal portal CSS custom properties, low-saturation interactive
 * state rules, document prose typography, and full-viewport layout lock synced
 * with the resolved theme.
 */
export const PortalThemeStyle = createGlobalStyle<Props>`
  :root {
    --background: ${({ isDark }) => (isDark ? "#0f1115" : "#ffffff")};
    --content: ${({ isDark }) => (isDark ? "#111318" : "#ffffff")};
    --card: ${({ isDark }) => (isDark ? "#171a21" : "#f8fafc")};
    --sidebar: ${({ isDark }) => (isDark ? "#13161b" : "#f6f7f9")};
    --border: ${({ isDark }) => (isDark ? "#262b35" : "#e5e7eb")};
    --card-border: ${({ isDark }) => (isDark ? "#1e232c" : "#eef0f3")};
    --foreground: ${({ isDark }) => (isDark ? "#e5e7eb" : "#111827")};
    --muted-foreground: ${({ isDark }) => (isDark ? "#9ca3af" : "#6b7280")};
    --placeholder: ${({ isDark }) => (isDark ? "#6b7280" : "#9ca3af")};
    --code-foreground: ${({ isDark }) => (isDark ? "#d1d5db" : "#1f2937")};
    --primary: ${({ isDark }) => (isDark ? "#3b82f6" : "#2563eb")};
    --primary-foreground: #ffffff;
    --accent: ${({ isDark }) => (isDark ? "#20242d" : "#f1f3f6")};
    --link: ${({ isDark }) => (isDark ? "#60a5fa" : "#2563eb")};
    --portal-danger: #ef4444;
    --portal-danger-bg: #dc2626;
    --portal-star: #f5b301;
    --portal-font: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC",
      "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
    --portal-mono: "SF Mono", Menlo, Consolas, monospace;
  }

  html,
  body,
  #root {
    height: 100%;
    background: var(--background);
    color: var(--foreground);
  }

  #portal-app {
    display: flex;
    flex-direction: column;
    height: 100vh;
    width: 100%;
    overflow: hidden;
    background: var(--background);
    color: var(--foreground);
    font-family: var(--portal-font);
    -webkit-font-smoothing: antialiased;
  }

  #portal-app * {
    scrollbar-width: thin;
    scrollbar-color: var(--border) transparent;
  }

  .portal-soft-hover {
    transition: background-color 0.12s ease, color 0.12s ease;
  }

  .portal-soft-hover:hover {
    background: color-mix(in srgb, var(--foreground) 5%, transparent);
    color: var(--foreground);
  }

  .portal-soft-active {
    background: color-mix(in srgb, var(--foreground) 8%, transparent);
    color: var(--foreground);
  }

  .portal-bar-active {
    position: relative;
  }

  .portal-bar-active::before {
    content: "";
    position: absolute;
    left: 0;
    top: 7px;
    bottom: 7px;
    width: 2px;
    border-radius: 2px;
    background: var(--primary);
  }

  .portal-chip-scroll {
    scrollbar-width: none;
  }

  .portal-chip-scroll::-webkit-scrollbar {
    display: none;
  }

  .portal-doc-prose {
    font-size: 16px;
    line-height: 1.75;
    color: var(--foreground);
  }

  .portal-doc-prose .ProseMirror {
    color: var(--foreground);
    font-size: 16px;
    line-height: 1.75;
  }

  .portal-doc-prose .ProseMirror h2 {
    font-size: 1.45em;
    font-weight: 600;
    line-height: 1.35;
    margin: 1.6em 0 0.45em;
    scroll-margin-top: 24px;
  }

  .portal-doc-prose .ProseMirror h3 {
    font-size: 1.18em;
    font-weight: 600;
    line-height: 1.4;
    margin: 1.3em 0 0.35em;
    scroll-margin-top: 24px;
  }

  .portal-doc-prose .ProseMirror a {
    color: var(--link);
    text-decoration-color: color-mix(in srgb, var(--link) 35%, transparent);
    text-underline-offset: 3px;
  }

  .portal-doc-prose .ProseMirror a:hover {
    text-decoration-color: var(--link);
  }

  .portal-doc-prose .ProseMirror blockquote {
    border-left: 3px solid var(--border);
    padding-left: 1em;
    color: var(--muted-foreground);
  }

  .portal-doc-prose .ProseMirror pre {
    font-family: var(--portal-mono);
    font-size: 13.5px;
    line-height: 1.6;
    padding: 12px 16px;
    border-radius: 8px;
    background: var(--card);
    color: var(--code-foreground);
  }

  .portal-doc-prose .ProseMirror code {
    font-family: var(--portal-mono);
    font-size: 0.86em;
    padding: 0.15em 0.4em;
    border-radius: 4px;
    background: var(--accent);
  }

  .portal-doc-prose .ProseMirror pre code {
    background: transparent;
    padding: 0;
  }
`;
